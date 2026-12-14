import { useState } from 'react';
import classNames from 'classnames';
import {
  Button,
  Checkbox,
  Flex,
  Input,
  InputNumber,
  Modal,
  Radio,
  Segmented,
  Select,
  Tooltip,
  Typography
} from 'antd';
import type {
  CharacterGearItem,
  CharacterRecord,
  ResolveDamage
} from '../../../api/characters';
import Table, { type TableSortDirection } from '../../molecules/table/table';
import type Character from '../../../entities/character';

import './other-data.css';

function displayValue(value?: string | null) {
  return value?.trim() ? value : '—';
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        d="M12 5v14M5 12h14"
      />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        d="M5 12h14"
      />
    </svg>
  );
}

function lastIndexWhere<T>(
  items: readonly T[],
  predicate: (item: T) => boolean
): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index])) {
      return index;
    }
  }
  return -1;
}

function inventoryLine(
  name: string,
  description: string,
  quantity: number,
  cp: number
) {
  return {
    name: quantity > 1 ? `${name} ×${quantity}` : name,
    description,
    cp
  };
}

function gearInventory(character: Character) {
  const catalog = new Map(
    character.gearCatalog.map((item) => [
      item.slug,
      { name: item.name, description: item.description ?? '', cp: item.cp }
    ])
  );
  const grouped = new Map<
    string,
    {
      name: string;
      description: string;
      cp: number;
      quantity: number;
      slug?: string;
      customRow?: string[];
    }
  >();

  function addCatalogItem(item: { slug: string; cp: number }) {
    const key = `${item.slug}:${item.cp}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.quantity += 1;
    } else {
      const listed = catalog.get(item.slug);
      grouped.set(key, {
        name: listed?.name ?? item.slug,
        description: listed?.description ?? '',
        cp: item.cp,
        quantity: 1,
        slug: item.slug
      });
    }
  }

  for (const item of character.gear) {
    addCatalogItem(item);
  }
  for (const slug of character.characterRecord.freeChoiceGear ?? []) {
    const item = catalog.get(slug);
    if (item) {
      addCatalogItem({ slug, cp: item.cp });
    }
  }
  for (const row of character.characterRecord.customGear ?? []) {
    const [name, description, category, cpText] = row.map((cell) => cell.trim());
    if (name && description && category && /^\d+$/.test(cpText)) {
      const cp = Number(cpText);
      const key = `custom:${JSON.stringify(row)}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.quantity += 1;
      } else {
        grouped.set(key, {
          name,
          description,
          cp,
          quantity: 1,
          customRow: row
        });
      }
    }
  }
  for (const item of [character.startingWeapon, character.startingGear]) {
    if (item) {
      addCatalogItem(item);
    }
  }
  return [...grouped.values()].map((item) => ({
    ...inventoryLine(item.name, item.description, item.quantity, item.cp),
    sortName: item.name,
    slug: item.slug,
    customRow: item.customRow
  }));
}

const GEAR_SORT_KEYS = ['name', 'description', 'cp'] as const;
type GearSortKey = (typeof GEAR_SORT_KEYS)[number];

function compareGearRows(
  left: ReturnType<typeof gearInventory>[number],
  right: ReturnType<typeof gearInventory>[number],
  key: GearSortKey,
  direction: TableSortDirection
) {
  const order = direction === 'asc' ? 1 : -1;
  if (key === 'cp') {
    return (left.cp - right.cp) * order;
  }
  const leftValue = key === 'name' ? left.sortName : left.description;
  const rightValue = key === 'name' ? right.sortName : right.description;
  return (
    leftValue.localeCompare(rightValue, undefined, { sensitivity: 'base' }) *
    order
  );
}

function GearInventory({
  character,
  onAddGear,
  onAddCustomGear,
  onInventoryChange
}: {
  character: Character;
  onAddGear: (gear: CharacterGearItem[], breakApartBugOutKits: boolean) => void;
  onAddCustomGear: (
    rows: string[][],
    breakApartBugOutKits: boolean
  ) => void;
  onInventoryChange: (record: CharacterRecord) => void;
}) {
  const rows = gearInventory(character);
  const [sortColumn, setSortColumn] = useState<number | null>(null);
  const [sortDirection, setSortDirection] = useState<TableSortDirection>('asc');
  const [warningOpen, setWarningOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addMode, setAddMode] = useState<'Catalog' | 'Custom'>('Catalog');
  const [selectedSlug, setSelectedSlug] = useState<string>();
  const [customName, setCustomName] = useState('');
  const [customCharacteristic, setCustomCharacteristic] = useState('');
  const [customCp, setCustomCp] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [pendingAdjustment, setPendingAdjustment] = useState<{
    row: (typeof rows)[number];
    direction: 'add' | 'remove';
      } | null>(null);
  const items = [...character.gearCatalog].sort((left, right) =>
    left.name.localeCompare(right.name)
  );
  const breaksApartBugOutKits =
    character.characterRecord.startingGearMethod === 'bug-out' &&
    character.characterRecord.bugOut !== false;

  function addOne(
    row: ReturnType<typeof gearInventory>[number],
    breakApart = false
  ) {
    const record = {
      ...character.characterRecord,
      ...(breakApart ? { bugOut: false } : {})
    };
    if (row.slug) {
      onInventoryChange({
        ...record,
        gear: [
          ...(record.gear ?? []),
          { slug: row.slug, cp: row.cp, equipped: true }
        ]
      });
    } else if (row.customRow) {
      onInventoryChange({
        ...record,
        customGear: [...(record.customGear ?? []), [...row.customRow]]
      });
    }
  }

  function removeOne(
    row: ReturnType<typeof gearInventory>[number],
    breakApart = false
  ) {
    const record = {
      ...character.characterRecord,
      ...(breakApart ? { bugOut: false } : {})
    };
    if (row.slug) {
      const gearIndex = lastIndexWhere(
        record.gear ?? [],
        (item) => item.slug === row.slug && item.cp === row.cp
      );
      if (gearIndex >= 0) {
        onInventoryChange({
          ...record,
          gear: (record.gear ?? []).filter((_, index) => index !== gearIndex)
        });
        return;
      }
      const freeChoiceIndex = (record.freeChoiceGear ?? []).lastIndexOf(row.slug);
      if (freeChoiceIndex >= 0) {
        onInventoryChange({
          ...record,
          freeChoiceGear: (record.freeChoiceGear ?? []).filter(
            (_, index) => index !== freeChoiceIndex
          )
        });
        return;
      }
      if (
        record.startingWeapon?.slug === row.slug &&
        record.startingWeapon.cp === row.cp
      ) {
        const nextRecord = { ...record };
        delete nextRecord.startingWeapon;
        onInventoryChange(nextRecord);
        return;
      }
      if (
        record.startingGear?.slug === row.slug &&
        record.startingGear.cp === row.cp
      ) {
        const nextRecord = { ...record };
        delete nextRecord.startingGear;
        onInventoryChange(nextRecord);
      }
    } else if (row.customRow) {
      const index = lastIndexWhere(
        record.customGear ?? [],
        (item) => JSON.stringify(item) === JSON.stringify(row.customRow)
      );
      if (index >= 0) {
        onInventoryChange({
          ...record,
          customGear: (record.customGear ?? []).filter(
            (_, rowIndex) => rowIndex !== index
          )
        });
      }
    }
  }

  function adjustOne(
    row: ReturnType<typeof gearInventory>[number],
    direction: 'add' | 'remove'
  ) {
    if (breaksApartBugOutKits) {
      setPendingAdjustment({ row, direction });
      setWarningOpen(true);
      return;
    }
    if (direction === 'add') {
      addOne(row);
    } else {
      removeOne(row);
    }
  }

  function openPicker() {
    if (breaksApartBugOutKits) {
      setWarningOpen(true);
    } else {
      setPickerOpen(true);
    }
  }

  function addGear() {
    const itemQuantity = Math.min(999, Math.max(1, Math.floor(quantity)));
    if (addMode === 'Catalog') {
      const item = items.find((option) => option.slug === selectedSlug);
      if (!item) {
        return;
      }
      onAddGear(
        Array.from({ length: itemQuantity }, () => ({
          slug: item.slug,
          cp: item.cp,
          equipped: true
        })),
        breaksApartBugOutKits
      );
    } else {
      const name = customName.trim();
      const characteristic = customCharacteristic.trim();
      if (!name || !characteristic || customCp === null || customCp < 0) {
        return;
      }
      onAddCustomGear(
        Array.from({ length: itemQuantity }, () => [
          name,
          characteristic,
          'gear',
          String(customCp)
        ]),
        breaksApartBugOutKits
      );
    }
    setSelectedSlug(undefined);
    setCustomName('');
    setCustomCharacteristic('');
    setCustomCp(null);
    setQuantity(1);
    setPickerOpen(false);
  }

  function sortByColumn(columnIndex: number) {
    if (sortColumn === columnIndex) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortColumn(columnIndex);
    setSortDirection('asc');
  }

  const displayedRows = [...rows];
  if (sortColumn !== null) {
    displayedRows.sort((left, right) =>
      compareGearRows(left, right, GEAR_SORT_KEYS[sortColumn], sortDirection)
    );
  }

  const canAdd =
    addMode === 'Catalog'
      ? Boolean(selectedSlug)
      : Boolean(
        customName.trim() &&
        customCharacteristic.trim() &&
        customCp !== null &&
        customCp >= 0
      );

  return (
    <div className="other-data__inventory">
      <Flex className="other-data__inventory-heading" align="center" justify="space-between">
        <Typography.Title level={4}>Gear Inventory</Typography.Title>
        <Button
          aria-label="Add gear"
          title="Add gear"
          icon={<PlusIcon />}
          onClick={openPicker}
        />
      </Flex>
      <Table
        headers={['Item', 'Characteristic', 'CP']}
        sortable
        sortColumn={sortColumn}
        sortDirection={sortDirection}
        onHeaderClick={sortByColumn}
        rows={displayedRows.map((row) => [
          <Flex className="other-data__inventory-item" align="center" gap={6}>
            <span>{row.name}</span>
            <Flex className="other-data__inventory-controls" align="center" gap={4}>
              <Button
                size="small"
                shape="circle"
                aria-label={`Remove one ${row.name}`}
                title={`Remove one ${row.name}`}
                icon={<MinusIcon />}
                onClick={() => adjustOne(row, 'remove')}
              />
              <Button
                size="small"
                shape="circle"
                aria-label={`Add one ${row.name}`}
                title={`Add one ${row.name}`}
                icon={<PlusIcon />}
                onClick={() => adjustOne(row, 'add')}
              />
            </Flex>
          </Flex>,
          <span className="other-data__characteristic" title={row.description}>
            {row.description}
          </span>,
          row.cp
        ])}
      />
      <Modal
        title="Break apart Bug-Out kits?"
        open={warningOpen}
        okText="Continue"
        cancelText="Cancel"
        onCancel={() => {
          setPendingAdjustment(null);
          setWarningOpen(false);
        }}
        onOk={() => {
          setWarningOpen(false);
          if (pendingAdjustment) {
            if (pendingAdjustment.direction === 'add') {
              addOne(pendingAdjustment.row, true);
            } else {
              removeOne(pendingAdjustment.row, true);
            }
            setPendingAdjustment(null);
          } else {
            setPickerOpen(true);
          }
        }}
      >
        <Typography.Paragraph>
          Changing individual gear will stop tracking your inventory as Bug-Out
          kits. Existing items will remain in your inventory as individual
          items.
        </Typography.Paragraph>
      </Modal>
      <Modal
        title="Add gear"
        open={pickerOpen}
        okText="Add Gear"
        okButtonProps={{ disabled: !canAdd }}
        onCancel={() => {
          setSelectedSlug(undefined);
          setCustomName('');
          setCustomCharacteristic('');
          setCustomCp(null);
          setQuantity(1);
          setPickerOpen(false);
        }}
        onOk={addGear}
      >
        <Flex vertical gap={12}>
          <Segmented
            block
            options={['Catalog', 'Custom']}
            value={addMode}
            onChange={(value) => setAddMode(value as 'Catalog' | 'Custom')}
          />
          {addMode === 'Catalog' ? (
            <Select
              className="other-data__gear-select"
              showSearch
              placeholder="Choose gear"
              value={selectedSlug}
              optionFilterProp="label"
              options={items.map((item) => ({
                value: item.slug,
                label: `${item.name} (${item.cp} CP)`
              }))}
              onChange={setSelectedSlug}
            />
          ) : (
            <>
              <Input
                aria-label="Custom item name"
                placeholder="Item name"
                value={customName}
                onChange={(event) => setCustomName(event.target.value)}
              />
              <Input
                aria-label="Custom item characteristic"
                placeholder="Characteristic"
                value={customCharacteristic}
                onChange={(event) =>
                  setCustomCharacteristic(event.target.value)
                }
              />
              <InputNumber
                className="other-data__gear-select"
                aria-label="Custom item CP value"
                placeholder="CP value"
                min={0}
                precision={0}
                value={customCp}
                onChange={setCustomCp}
              />
            </>
          )}
          <Flex align="center" gap={8}>
            <Typography.Text>Quantity</Typography.Text>
            <InputNumber
              min={1}
              max={999}
              precision={0}
              value={quantity}
              onChange={(value) => setQuantity(value ?? 1)}
            />
          </Flex>
        </Flex>
      </Modal>
    </div>
  );
}

function SpecialAbilities({ character }: { character: Character }) {
  return (
    <div className="other-data__abilities">
      <Typography.Title level={4}>Special abilities</Typography.Title>
      <Table
        headers={['Source', 'Ability Name', 'Effect']}
        rows={character.specialAbilityRows.map((ability) => [
          ability.source,
          ability.name,
          <span className="other-data__characteristic" title={ability.effect}>
            {displayValue(ability.effect)}
          </span>
        ])}
      />
    </div>
  );
}

const RESOLVE_DAMAGE_ROWS: { key: keyof ResolveDamage; label: string }[] = [
  { key: 'unnerved', label: 'Unnerved (disadv on rolls)' },
  { key: 'shaken', label: 'Shaken (-3 initiative)' },
  { key: 'insanity', label: 'Insanity Condition' }
];

const INFECTION_ROWS = [
  { stage: 1, name: 'Incubation' },
  { stage: 2, name: 'Gestation' },
  { stage: 3, name: 'Symptomatic' },
  { stage: 4, name: 'Prodromal' },
  { stage: 5, name: 'Acute' },
  { stage: 6, name: 'Transform/Die' }
];

function CountStat({
  label,
  value,
  onChange,
  min = 0
}: {
  label: string;
  value?: number;
  onChange: (value: number | null) => void;
  min?: number;
}) {
  return (
    <div className="other-data__stat">
      <Typography.Text>{label}</Typography.Text>
      <InputNumber
        size="small"
        min={min}
        precision={0}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

const HUNGER_TOOLTIP = (
  <>
    <div>1/4 FOR = Starving</div>
    <div>1/2 FOR = Emaciated</div>
    <div>FOR = Dead</div>
  </>
);

function Status({
  character,
  onResolveDamageChange,
  onInfectionChange,
  onHungerChange,
  onCountChange
}: {
  character: Character;
  onResolveDamageChange: (resolveDamage: ResolveDamage) => void;
  onInfectionChange: (infectionStage: number | null) => void;
  onHungerChange: (hunger: number | null) => void;
  onCountChange: (
    field: 'cp' | 'cx' | 'totalXp',
    value: number | null
  ) => void;
}) {
  const damage = character.characterRecord.resolveDamage ?? {
    unnerved: false,
    shaken: false,
    insanity: false
  };
  const infectionStage = character.characterRecord.infectionStage;

  return (
    <div className="other-data__status">
      <div className="other-data__resolve">
        <div className="other-data__resolve-body">
          <Typography.Title level={4}>Resolve DMG</Typography.Title>
          <Table
            headers={[]}
            rows={RESOLVE_DAMAGE_ROWS.map((row) => [
              row.label,
              <Checkbox
                key={row.key}
                checked={damage[row.key]}
                onChange={(event) =>
                  onResolveDamageChange({ ...damage, [row.key]: event.target.checked })
                }
              />
            ])}
          />
        </div>
        <Tooltip title={HUNGER_TOOLTIP}>
          <div className="other-data__hunger">
            <Typography.Text>Hunger</Typography.Text>
            <InputNumber
              size="small"
              min={0}
              precision={0}
              value={character.characterRecord.hunger}
              onChange={onHungerChange}
            />
          </div>
        </Tooltip>
      </div>
      <div className="other-data__tracked">
        <Typography.Title className="other-data__backpack-title" level={4} style={{ marginBottom: 0 }}>
          Backpack
        </Typography.Title>
        <div className="other-data__stat-columns">
          <div className="other-data__stat-column">
            <CountStat
              label="CP"
              value={character.characterRecord.cp}
              onChange={(value) => onCountChange('cp', value)}
            />
            <CountStat
              label="CX"
              value={character.characterRecord.cx}
              onChange={(value) => onCountChange('cx', value)}
            />
          </div>
          <div className="other-data__stat-column">
            <div className="other-data__stat">
              <Typography.Text>Unused XP</Typography.Text>
              <Typography.Text>{character.unusedXp}</Typography.Text>
            </div>
            <CountStat
              label="Total XP"
              value={character.totalXp}
              onChange={(value) =>
                onCountChange('totalXp', value ?? character.spentXp)
              }
              min={character.spentXp}
            />
          </div>
        </div>
        <div
          className={
            character.gearCp > 200 + character.build
              ? 'other-data__encumbrance other-data__encumbrance--over'
              : 'other-data__encumbrance'
          }
        >
          <Typography.Text className="other-data__encumbrance-title" strong>
            Encumbrance
          </Typography.Text>
          <Typography.Text className="other-data__encumbrance-effect">
            -1 Initiative, disadv to dodge, 1/2 move
          </Typography.Text>
          <Typography.Text>Total CP: {character.gearCp}</Typography.Text>
        </div>
      </div>
      <div className="other-data__infection">
        <Typography.Title level={4}>Infection</Typography.Title>
        <Table
          headers={['Stage', 'Infection', '']}
          rows={INFECTION_ROWS.map((row) => [
            row.stage,
            row.name,
            <Radio
              key={row.stage}
              checked={infectionStage === row.stage}
              onClick={() =>
                onInfectionChange(infectionStage === row.stage ? null : row.stage)
              }
            />
          ])}
        />
      </div>
    </div>
  );
}

const OTHER_DATA_VIEWS = ['Inventory', 'Abilities', 'Status'] as const;
type OtherDataView = (typeof OTHER_DATA_VIEWS)[number];

function panelClassName(panel: OtherDataView, view: OtherDataView) {
  return classNames(
    'other-data__panel',
    `other-data__panel--${panel.toLowerCase()}`,
    { 'other-data__panel--active': panel === view }
  );
}

export function OtherData({
  character,
  onAddGear,
  onAddCustomGear,
  onInventoryChange,
  onResolveDamageChange,
  onInfectionChange,
  onHungerChange,
  onCountChange
}: {
  character: Character;
  onAddGear: (gear: CharacterGearItem[], breakApartBugOutKits: boolean) => void;
  onAddCustomGear: (
    rows: string[][],
    breakApartBugOutKits: boolean
  ) => void;
  onInventoryChange: (record: CharacterRecord) => void;
  onResolveDamageChange: (resolveDamage: ResolveDamage) => void;
  onInfectionChange: (infectionStage: number | null) => void;
  onHungerChange: (hunger: number | null) => void;
  onCountChange: (
    field: 'cp' | 'cx' | 'totalXp',
    value: number | null
  ) => void;
}) {
  const [view, setView] = useState<OtherDataView>('Inventory');

  return (
    <section className="other-data other-data--segment">
      <Segmented
        block
        className="other-data__switch"
        options={[...OTHER_DATA_VIEWS]}
        value={view}
        onChange={(value) => setView(value as OtherDataView)}
      />
      <div className={panelClassName('Inventory', view)}>
        <GearInventory
          character={character}
          onAddGear={onAddGear}
          onAddCustomGear={onAddCustomGear}
          onInventoryChange={onInventoryChange}
        />
      </div>
      <div className={panelClassName('Abilities', view)}>
        <SpecialAbilities character={character} />
      </div>
      <div className={panelClassName('Status', view)}>
        <Status
          character={character}
          onResolveDamageChange={onResolveDamageChange}
          onInfectionChange={onInfectionChange}
          onHungerChange={onHungerChange}
          onCountChange={onCountChange}
        />
      </div>
    </section>
  );
}
