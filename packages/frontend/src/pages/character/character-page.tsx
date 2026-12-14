import { Alert, Button, Flex, Modal, Spin, Typography } from 'antd';
import { ArrowIcon } from '../../components/atom/arrow-icon-button/arrow-icon-button';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BaseStats, BaseStatsMobile } from '../../components/organisms/base-stats/base-stats';
import { Actions, ActionsMobile } from '../../components/organisms/actions/actions';
import { OtherData } from '../../components/organisms/other-data/other-data';
import CharacterAdvancement from '../../components/organisms/character-advancement/character-advancement';
import { SpecialStats, SpecialStatsMobile } from '../../components/organisms/special-stats/special-stats';
import {
  getCharacter,
  saveCharacter,
  type CharacterGearItem,
  type CharacterRecord,
  type ResolveDamage
} from '../../api/characters';
import { useAuth } from '../../contexts/auth-context';
import { useCoreGameData } from '../../contexts/core-game-data-context';
import Character, {
  PSYCHIC_POWER_LUCKY_MUTATION,
  UNCANNY_ABILITIES_LUCKY_MUTATION
} from '../../entities/character';
import {
  buildCreationConfig,
  incompleteCreationPath
} from '../character-creation/creation-config';

import './character-page.css';

function EditIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
      />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z"
      />
    </svg>
  );
}

function AdvancementIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 19V5M6 11l6-6 6 6"
      />
    </svg>
  );
}

function printCharacterSheet(name?: string | null) {
  const previousTitle = document.title;
  if (name?.trim()) {
    document.title = name.trim();
  }
  window.addEventListener(
    'afterprint',
    () => {
      document.title = previousTitle;
    },
    { once: true }
  );
  window.print();
}

function displayValue(value?: string | null) {
  return value?.trim() ? value : '—';
}

function formatAge(age: number, category?: string | null) {
  if (!category?.trim()) {
    return '—';
  }
  return `${age} (${category.toLowerCase()})`;
}

function withoutLeadingThe(name?: string | null) {
  return displayValue(name).replace(/^The\s+/, '');
}

export default function CharacterPage() {
  const { characterId } = useParams();
  const navigate = useNavigate();
  const { userId } = useAuth();
  const coreGameData = useCoreGameData();
  const [character, setCharacter] = useState<Character | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [advancementOpen, setAdvancementOpen] = useState(false);
  const [advancementWarningOpen, setAdvancementWarningOpen] = useState(false);

  useEffect(() => {
    if (!characterId || !userId || !coreGameData || coreGameData.loading) {
      return;
    }
    if (coreGameData.error) {
      setError(coreGameData.error);
      setLoading(false);
      return;
    }
    if (
      !coreGameData.archetypes ||
      !coreGameData.apocalypses ||
      !coreGameData.ages ||
      !coreGameData.skills ||
      !coreGameData.specialAbilities ||
      !coreGameData.luckyMutations ||
      !coreGameData.negativeTraits ||
      !coreGameData.startingGear
    ) {
      return;
    }

    const gameData = coreGameData;
    let cancelled = false;

    async function loadCharacter() {
      setLoading(true);
      setError('');
      try {
        const record = await getCharacter(userId, characterId!);
        const loaded = new Character(gameData, record);
        const nextRecord = { ...record };
        if (typeof record.currentHp !== 'number' && loaded.allEffectiveStats) {
          nextRecord.currentHp = loaded.hp;
        }
        if (typeof record.currentArmor !== 'number') {
          nextRecord.currentArmor = loaded.armorMax;
        }
        const seeded =
          nextRecord.currentHp !== record.currentHp ||
          nextRecord.currentArmor !== record.currentArmor;
        if (seeded) {
          await saveCharacter(userId, nextRecord);
        }
        if (!cancelled) {
          setCharacter(new Character(gameData, seeded ? nextRecord : record));
        }
      } catch (reason) {
        if (!cancelled) {
          setError(
            reason instanceof Error ? reason.message : 'Unable to load character.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadCharacter();
    return () => {
      cancelled = true;
    };
  }, [
    characterId,
    userId,
    coreGameData?.loading,
    coreGameData?.error,
    coreGameData?.archetypes,
    coreGameData?.apocalypses,
    coreGameData?.ages,
    coreGameData?.skills,
    coreGameData?.specialAbilities,
    coreGameData?.luckyMutations,
    coreGameData?.negativeTraits,
    coreGameData?.startingGear
  ]);

  useEffect(() => {
    if (
      !character ||
      !coreGameData ||
      coreGameData.loading ||
      !coreGameData.archetypes ||
      !coreGameData.apocalypses ||
      !coreGameData.ages ||
      !coreGameData.skills ||
      !coreGameData.specialAbilities ||
      !coreGameData.luckyMutations ||
      !coreGameData.negativeTraits ||
      !coreGameData.startingGear
    ) {
      return;
    }
    const path = incompleteCreationPath(
      character,
      buildCreationConfig(
        coreGameData.archetypes,
        coreGameData.apocalypses,
        coreGameData.ages,
        character.luckyMutation === PSYCHIC_POWER_LUCKY_MUTATION,
        character.luckyMutation === UNCANNY_ABILITIES_LUCKY_MUTATION,
        character.characterRecord.startingGearMethod !== 'free-choice'
      )
    );
    if (path) {
      navigate(path, { replace: true });
    }
  }, [
    character,
    coreGameData,
    coreGameData?.loading,
    coreGameData?.archetypes,
    coreGameData?.apocalypses,
    coreGameData?.ages,
    coreGameData?.skills,
    coreGameData?.specialAbilities,
    coreGameData?.luckyMutations,
    coreGameData?.negativeTraits,
    coreGameData?.startingGear,
    navigate
  ]);

  if (loading || coreGameData?.loading) {
    return (
      <Flex className="characters-loading" justify="center">
        <Spin size="large" />
      </Flex>
    );
  }

  if (error || !character) {
    return <Alert message={error || 'Unable to load character.'} type="error" showIcon />;
  }

  const record = character.characterRecord;
  const loadedCharacter = character;

  function openAdvancement() {
    if (record.advancementStarted) {
      setAdvancementOpen(true);
    } else {
      setAdvancementWarningOpen(true);
    }
  }

  function persistRecord(nextRecord: CharacterRecord) {
    if (!userId || !coreGameData?.startingGear) {
      return;
    }
    setCharacter(new Character(coreGameData, nextRecord));
    void saveCharacter(userId, nextRecord);
  }

  function persistCurrents(patch: {
    currentArmor?: number;
    currentHp?: number;
    resolveDamage?: ResolveDamage;
    gear?: CharacterGearItem[];
    customGear?: string[][];
    bugOut?: boolean;
    infectionStage?: number | null;
    hunger?: number | null;
    cp?: number | null;
    cx?: number | null;
    totalXp?: number | null;
  }) {
    if (!userId || !coreGameData?.startingGear) {
      return;
    }
    const nextRecord: CharacterRecord = { ...loadedCharacter.characterRecord };
    const optionalCounts = [
      'infectionStage',
      'hunger',
      'cp',
      'cx',
      'totalXp'
    ] as const;
    if (patch.currentArmor !== undefined) {
      nextRecord.currentArmor = patch.currentArmor;
    }
    if (patch.currentHp !== undefined) {
      nextRecord.currentHp = patch.currentHp;
    }
    if (patch.resolveDamage !== undefined) {
      nextRecord.resolveDamage = patch.resolveDamage;
    }
    if (patch.gear !== undefined) {
      nextRecord.gear = patch.gear;
    }
    if (patch.customGear !== undefined) {
      nextRecord.customGear = patch.customGear;
    }
    if (patch.bugOut !== undefined) {
      nextRecord.bugOut = patch.bugOut;
    }
    for (const field of optionalCounts) {
      const value = patch[field];
      if (value === null) {
        delete nextRecord[field];
      } else if (value !== undefined) {
        nextRecord[field] = value;
      }
    }
    persistRecord(nextRecord);
  }

  const printButton = (
    <Button
      aria-label="Print or save as PDF"
      title="Print or save as PDF"
      icon={<PrintIcon />}
      onClick={() => printCharacterSheet(record.name)}
    />
  );

  return (
    <>
    <section className="character-page character-page--wide">
      <Flex
        className="character-page__toolbar"
        justify="space-between"
        align="center"
        gap={12}
        wrap
      >
        <Button icon={<ArrowIcon left inline />} onClick={() => navigate('/')}>
          Back
        </Button>
        <Flex gap={8}>
          {printButton}
          <Button
            aria-label="Edit Character"
            icon={<EditIcon />}
            onClick={() =>
              navigate(
                `/character-creation/${encodeURIComponent(record.id)}`
              )
            }
          />
          <Button
            aria-label="Advance Character"
            title="Advance Character"
            icon={<AdvancementIcon />}
            onClick={openAdvancement}
          />
        </Flex>
      </Flex>

      <header>
        <Flex className="character-page__identity" align="center" justify="space-between" gap={16}>
          <Typography.Title
            className="character-page__name"
            level={2}
            style={{ marginBottom: 0 }}
          >
            {displayValue(record.name)}
          </Typography.Title>
          {[
            {
              label: 'Primary archetype',
              value: displayValue(character.primaryArchetype?.name)
            },
            {
              label: 'Secondary archetype',
              value: displayValue(character.secondaryArchetype?.name)
            },
            {
              label: 'Personal apocalypse',
              value: displayValue(character.personalApocalypse?.name)
            },
            {
              label: 'Age',
              value: formatAge(record.age, character.ageCategory?.category)
            }
          ].map((item) => (
            <Flex
              key={item.label}
              className={
                item.label === 'Age'
                  ? 'character-page__identity-item character-page__identity-item--age'
                  : 'character-page__identity-item'
              }
              vertical
            >
              <Typography.Text
                className="character-page__identity-label"
                type="secondary"
              >
                {item.label}
              </Typography.Text>
              <Typography.Text>{item.value}</Typography.Text>
            </Flex>
          ))}
        </Flex>
      </header>

      <BaseStats character={character} skills={coreGameData?.skills} />

      <SpecialStats
        character={character}
        onCurrentArmorChange={(currentArmor) => persistCurrents({ currentArmor })}
        onCurrentHpChange={(currentHp) => persistCurrents({ currentHp })}
      />

      <Actions character={character} />

      <OtherData
        character={character}
        onInventoryChange={persistRecord}
        onAddGear={(gearItems, breakApartBugOutKits) =>
          persistCurrents({
            gear: [...(record.gear ?? []), ...gearItems],
            ...(breakApartBugOutKits ? { bugOut: false } : {})
          })
        }
        onAddCustomGear={(rows, breakApartBugOutKits) =>
          persistCurrents({
            customGear: [...(record.customGear ?? []), ...rows],
            ...(breakApartBugOutKits ? { bugOut: false } : {})
          })
        }
        onResolveDamageChange={(resolveDamage) => persistCurrents({ resolveDamage })}
        onInfectionChange={(infectionStage) => persistCurrents({ infectionStage })}
        onHungerChange={(hunger) => persistCurrents({ hunger })}
        onCountChange={(field, value) => persistCurrents({ [field]: value })}
      />
    </section>
    <section className="character-page character-page--phone">
      <Flex
        className="character-page__toolbar"
        justify="space-between"
        align="center"
        gap={12}
        wrap
      >
        <Button icon={<ArrowIcon left inline />} onClick={() => navigate('/')}>
          Back
        </Button>
        <Flex gap={8}>
          {printButton}
          <Button
            aria-label="Edit Character"
            icon={<EditIcon />}
            onClick={() =>
              navigate(
                `/character-creation/${encodeURIComponent(record.id)}`
              )
            }
          />
          <Button
            aria-label="Advance Character"
            title="Advance Character"
            icon={<AdvancementIcon />}
            onClick={openAdvancement}
          />
        </Flex>
      </Flex>

      <header>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          {displayValue(record.name)}
        </Typography.Title>
        <Flex className="character-page__phone-identity" justify="space-between" gap={8}>
          <span>
            {[
              withoutLeadingThe(character.primaryArchetype?.name),
              withoutLeadingThe(character.secondaryArchetype?.name)
            ]
              .filter((name) => name !== '—')
              .join(' / ') || '—'}
          </span>
          <span>{displayValue(character.personalApocalypse?.name)}</span>
          <span>{formatAge(record.age, character.ageCategory?.category)}</span>
        </Flex>
      </header>

      <BaseStatsMobile character={character} skills={coreGameData?.skills} />

      <SpecialStatsMobile
        character={character}
        onCurrentArmorChange={(currentArmor) => persistCurrents({ currentArmor })}
        onCurrentHpChange={(currentHp) => persistCurrents({ currentHp })}
      />

      <ActionsMobile character={character} />

      <OtherData
        character={character}
        onInventoryChange={persistRecord}
        onAddGear={(gearItems, breakApartBugOutKits) =>
          persistCurrents({
            gear: [...(record.gear ?? []), ...gearItems],
            ...(breakApartBugOutKits ? { bugOut: false } : {})
          })
        }
        onAddCustomGear={(rows, breakApartBugOutKits) =>
          persistCurrents({
            customGear: [...(record.customGear ?? []), ...rows],
            ...(breakApartBugOutKits ? { bugOut: false } : {})
          })
        }
        onResolveDamageChange={(resolveDamage) => persistCurrents({ resolveDamage })}
        onInfectionChange={(infectionStage) => persistCurrents({ infectionStage })}
        onHungerChange={(hunger) => persistCurrents({ hunger })}
        onCountChange={(field, value) => persistCurrents({ [field]: value })}
      />
    </section>
    <Modal
      title="Advance this character?"
      open={advancementWarningOpen}
      okText="Continue"
      cancelText="Cancel"
      onCancel={() => setAdvancementWarningOpen(false)}
      onOk={() => {
        setAdvancementWarningOpen(false);
        setAdvancementOpen(true);
      }}
    >
      <Typography.Paragraph>
        After the first advancement purchase, character creation choices such
        as archetypes, skills, abilities, age, and starting gear can no longer
        be changed. Only Phase 6, Step 1—the personal description—will remain
        editable.
      </Typography.Paragraph>
    </Modal>
    <CharacterAdvancement
      open={advancementOpen}
      character={character}
      gameData={coreGameData!}
      onClose={() => setAdvancementOpen(false)}
      onAdvance={persistRecord}
    />
    </>
  );
}
