import { Alert, Flex, Modal, Select, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { CharacterRecord } from '../../../api/characters';
import {
  STATS,
  statKeys,
  type CharacterAdvancementId,
  type CoreGameData
} from '../../../api/core-game-data';
import Character, {
  MAX_SKILL_PROFICIENCY_LEVEL,
  MAX_UNCANNY_ABILITY_SKILL_SELECTIONS,
  UNCANNY_ABILITIES_LUCKY_MUTATION
} from '../../../entities/character';

function unique(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

export default function CharacterAdvancement({
  open,
  character,
  gameData,
  onClose,
  onAdvance
}: {
  open: boolean;
  character: Character;
  gameData: CoreGameData;
  onClose: () => void;
  onAdvance: (record: CharacterRecord) => void;
}) {
  const [type, setType] = useState<CharacterAdvancementId>('archetype-skill');
  const [selection, setSelection] = useState<string>();
  const [uncannySkills, setUncannySkills] = useState<string[]>([]);
  const record = character.characterRecord;
  const unusedXp = character.unusedXp;
  const advancements = gameData.otherRules?.characterAdvancement ?? [];
  const advancement = advancements.find((item) => item.id === type)!;

  useEffect(() => {
    setSelection(undefined);
    setUncannySkills([]);
  }, [type, open]);

  const options = useMemo(() => {
    const allSkills = gameData.skills ?? [];
    const archetypeSkillNames = new Set([
      ...(character.primaryArchetype?.skills ?? []),
      ...(character.secondaryArchetype?.skills ?? [])
    ]);
    const ownedPrimaryAbilities = new Set([
      character.primaryArchetypeSpecialAbility,
      ...(record.advancementPrimaryArchetypeSpecialAbilities ?? [])
    ]);
    const ownedSecondaryAbilities = new Set(
      record.advancementSecondaryArchetypeSpecialAbilities ?? []
    );
    const ownedApocalypseAbilities = new Set([
      character.personalApocalypseSpecialAbility,
      ...(record.advancementApocalypseSpecialAbilities ?? [])
    ]);
    const ownedMutations = new Set([
      character.luckyMutation,
      ...(record.advancementLuckyMutations ?? [])
    ]);

    let values: { value: string; label: string }[] = [];
    if (type === 'archetype-skill') {
      values = unique(
        [...archetypeSkillNames].filter(
          (name) => character.getSkillProficiencyLevel(name) === 0
        )
      ).map((name) => ({ value: name, label: name }));
    } else if (type === 'non-archetype-skill') {
      values = allSkills
        .filter(
          (skill) =>
            !archetypeSkillNames.has(skill.name) &&
            character.getSkillProficiencyLevel(skill.name) === 0
        )
        .map((skill) => ({ value: skill.name, label: skill.name }));
    } else if (type === 'skill-level') {
      values = allSkills
        .filter((skill) => {
          const level = character.getSkillProficiencyLevel(skill.name);
          return level > 0 && level < MAX_SKILL_PROFICIENCY_LEVEL;
        })
        .map((skill) => {
          const level = character.getSkillProficiencyLevel(skill.name);
          return {
            value: skill.name,
            label: `${skill.name} (level ${level} → ${level + 1})`
          };
        });
    } else if (type === 'primary-ability') {
      values = (gameData.specialAbilities ?? [])
        .filter(
          (ability) =>
            ability.source === character.primaryArchetype?.name &&
            !ownedPrimaryAbilities.has(ability.name)
        )
        .map((ability) => ({ value: ability.name, label: ability.name }));
    } else if (type === 'secondary-ability') {
      values = (gameData.specialAbilities ?? [])
        .filter(
          (ability) =>
            ability.source === character.secondaryArchetype?.name &&
            !ownedSecondaryAbilities.has(ability.name)
        )
        .map((ability) => ({ value: ability.name, label: ability.name }));
    } else if (type === 'apocalypse-ability') {
      values = (gameData.specialAbilities ?? [])
        .filter(
          (ability) =>
            ability.source === character.personalApocalypse?.name &&
            !ownedApocalypseAbilities.has(ability.name)
        )
        .map((ability) => ({ value: ability.name, label: ability.name }));
    } else if (type === 'lucky-mutation') {
      values = (gameData.luckyMutations ?? [])
        .filter((mutation) => !ownedMutations.has(mutation.name))
        .map((mutation) => ({ value: mutation.name, label: mutation.name }));
    } else if (type === 'remove-negative-trait') {
      values = character.negativeTraits.map((name) => ({
        value: name,
        label: name
      }));
    } else if (type === 'base-stat') {
      values = STATS.map((stat, index) => ({
        value: statKeys[index],
        label: stat.name
      }));
    }
    return values;
  }, [character, gameData, record, type]);

  const selectingUncannyAbilities =
    type === 'lucky-mutation' && selection === UNCANNY_ABILITIES_LUCKY_MUTATION;
  const available =
    type !== 'remove-negative-trait' || character.negativeTraits.length > 0;
  const canPurchase =
    Boolean(advancement) &&
    unusedXp >= advancement.cost &&
    available &&
    Boolean(selection) &&
    (!selectingUncannyAbilities ||
      uncannySkills.filter(Boolean).length ===
        MAX_UNCANNY_ABILITY_SKILL_SELECTIONS);

  function purchase() {
    if (!canPurchase) {
      return;
    }
    const nextRecord: CharacterRecord = {
      ...record,
      advancementStarted: true
    };
    if (
      type === 'archetype-skill' ||
      type === 'non-archetype-skill' ||
      type === 'skill-level'
    ) {
      const current = record.advancementSkillProficiencies?.[selection!] ?? 0;
      nextRecord.advancementSkillProficiencies = {
        ...record.advancementSkillProficiencies,
        [selection!]: current + 1
      };
    } else if (type === 'remove-negative-trait') {
      const traits = [...character.negativeTraits];
      const skills = [...character.negativeTraitSkills];
      const index = traits.indexOf(selection!);
      if (index < 0) {
        return;
      }
      traits.splice(index, 1);
      if (skills.length > traits.length) {
        skills.length = traits.length;
      }
      nextRecord.negativeTraits = traits;
      nextRecord.negativeTrait = traits[0] ?? '';
      nextRecord.negativeTraitSkills = skills;
      nextRecord.removedNegativeTraits = [
        ...(record.removedNegativeTraits ?? []),
        selection!
      ];
      if (traits.length === 0) {
        nextRecord.negativeTraitRemoved = true;
      }
    } else if (type === 'primary-ability') {
      nextRecord.advancementPrimaryArchetypeSpecialAbilities = [
        ...(record.advancementPrimaryArchetypeSpecialAbilities ?? []),
        selection!
      ];
    } else if (type === 'secondary-ability') {
      nextRecord.advancementSecondaryArchetypeSpecialAbilities = [
        ...(record.advancementSecondaryArchetypeSpecialAbilities ?? []),
        selection!
      ];
    } else if (type === 'apocalypse-ability') {
      nextRecord.advancementApocalypseSpecialAbilities = [
        ...(record.advancementApocalypseSpecialAbilities ?? []),
        selection!
      ];
    } else if (type === 'lucky-mutation') {
      nextRecord.advancementLuckyMutations = [
        ...(record.advancementLuckyMutations ?? []),
        selection!
      ];
      if (selection === UNCANNY_ABILITIES_LUCKY_MUTATION) {
        nextRecord.uncannyAbilitySkills = uncannySkills.filter(Boolean);
      }
    } else if (type === 'base-stat') {
      const stat = selection! as keyof typeof record.investedDevelopmentPoints;
      nextRecord.advancementStatBonuses = {
        ...record.advancementStatBonuses,
        [stat]: (record.advancementStatBonuses?.[stat] ?? 0) + 5
      };
    }
    onAdvance(nextRecord);
    setSelection(undefined);
    setUncannySkills([]);
  }

  return (
    <Modal
      title="Character Advancement"
      open={open}
      okText={`Purchase (${advancement?.cost ?? 0} XP)`}
      okButtonProps={{ disabled: !canPurchase }}
      onOk={purchase}
      onCancel={onClose}
      cancelText="Close"
    >
      <Flex vertical gap={16}>
        <Typography.Text strong>Unused XP: {unusedXp}</Typography.Text>
        <Select
          aria-label="Advancement type"
          value={type}
          options={advancements.map((item) => ({
            value: item.id,
            label: `${item.label} — ${item.cost} XP`
          }))}
          onChange={setType}
        />
        <Select
          aria-label="Advancement selection"
          showSearch
          optionFilterProp="label"
          placeholder={options.length > 0 ? 'Choose an option' : 'No options available'}
          value={selection}
          options={options}
          disabled={options.length === 0}
          onChange={(value) => {
            setSelection(value);
            setUncannySkills([]);
          }}
        />
        {selectingUncannyAbilities &&
          [0, 1].map((index) => (
            <Select
              key={index}
              aria-label={`Uncanny Ability skill ${index + 1}`}
              showSearch
              optionFilterProp="label"
              placeholder={`Skill ${index + 1}`}
              value={uncannySkills[index]}
              options={(gameData.skills ?? [])
                .filter((skill) => {
                  const alreadyPicked = uncannySkills.filter(
                    (name, skillIndex) =>
                      skillIndex !== index && name === skill.name
                  ).length;
                  return (
                    character.getSkillProficiencyLevel(skill.name) +
                      alreadyPicked <
                    MAX_SKILL_PROFICIENCY_LEVEL
                  );
                })
                .map((skill) => ({
                  value: skill.name,
                  label: skill.name
                }))}
              onChange={(value) => {
                const next = [...uncannySkills];
                next[index] = value;
                setUncannySkills(next);
              }}
            />
          ))}
        {advancement && unusedXp < advancement.cost && (
          <Alert
            type="warning"
            showIcon
            message={`You need ${advancement.cost - unusedXp} more XP.`}
          />
        )}
      </Flex>
    </Modal>
  );
}
