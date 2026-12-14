import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState
} from 'react';
import Character, {
  buildSkillProficiencies,
  CreationStage,
  INITIAL_FREE_DEVELOPMENT_POINTS,
  MAX_COMBAT_SKILL_SELECTIONS,
  MAX_SKILL_PROFICIENCY_LEVEL,
  PSYCHIC_POWER_LUCKY_MUTATION,
  UNCANNY_ABILITIES_LUCKY_MUTATION,
  SCIENTIST_ARCHETYPE_NAME,
  type SkillSelectionAction,
  type SkillSelectionSource
} from '../entities/character';
import type { CoreGameData } from '../api/core-game-data';
import { useCoreGameData } from './core-game-data-context';
import { useAuth } from './auth-context';
import {
  CharacterRecord,
  CharacterStats,
  getCharacter,
  saveCharacter
} from '../api/characters';
import { buildCreationConfig } from '../pages/character-creation/creation-config';
import {
  CharacterCreationContext,
  useCharacterCreation
} from './character-creation-context';

export type {
  Step,
  Phase,
  CreationConfigData
} from '../pages/character-creation/creation-types';
export { useCharacterCreation };

type ReadyCoreGameData = NonNullable<ReturnType<typeof useCoreGameData>> & {
  archetypes: NonNullable<CoreGameData['archetypes']>;
  apocalypses: NonNullable<CoreGameData['apocalypses']>;
  ages: NonNullable<CoreGameData['ages']>;
  skills: NonNullable<CoreGameData['skills']>;
  specialAbilities: NonNullable<CoreGameData['specialAbilities']>;
  luckyMutations: NonNullable<CoreGameData['luckyMutations']>;
  negativeTraits: NonNullable<CoreGameData['negativeTraits']>;
  startingGear: NonNullable<CoreGameData['startingGear']>;
  bugOutKits: NonNullable<CoreGameData['bugOutKits']>;
};

function isCoreGameDataReady(
  coreGameData: ReturnType<typeof useCoreGameData>
): coreGameData is ReadyCoreGameData {
  return (
    coreGameData !== null &&
    Boolean(
      coreGameData.archetypes &&
        coreGameData.apocalypses &&
        coreGameData.ages &&
        coreGameData.skills &&
        coreGameData.specialAbilities &&
        coreGameData.luckyMutations &&
        coreGameData.negativeTraits &&
        coreGameData.startingGear &&
        coreGameData.bugOutKits
    )
  );
}

export function CharacterCreationProvider({
  characterId,
  children
}: {
  characterId: string;
  children: ReactNode;
}) {
  const coreGameData = useCoreGameData();
  const { userId } = useAuth();
  const [character, doSetDraft] = useState<Character | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const dataReady = isCoreGameDataReady(coreGameData);

  const setDraft = useCallback(
    (draft: CharacterRecord) => {
      if (!isCoreGameDataReady(coreGameData)) {
        return;
      }
      doSetDraft(new Character(coreGameData, draft));
    },
    [coreGameData]
  );

  const updateCreationStage = useCallback(
    (stage: CreationStage) => {
      if (!isCoreGameDataReady(coreGameData) || !character) {
        return;
      }
      doSetDraft(
        new Character(coreGameData, {
          ...character.characterRecord,
          creationStage: { phase: stage[0], step: stage[1] }
        })
      );
    },
    [character, coreGameData]
  );

  const updateMajorSelection = useCallback(
    (
      target: 'primaryArchetype' | 'secondaryArchetype' | 'personalApocalypse',
      selection: string
    ) => {
      if (!isCoreGameDataReady(coreGameData) || !character) {
        return;
      }
      if (
        target === 'secondaryArchetype' &&
        selection &&
        selection === character.characterRecord.primaryArchetype
      ) {
        return;
      }
      const nextRecord = {
        ...character.characterRecord,
        [target]: selection
      };
      if (
        target === 'primaryArchetype' &&
        selection !== character.characterRecord.primaryArchetype
      ) {
        nextRecord.primaryArchetypeSpecialAbility = '';
        if (
          selection &&
          selection === character.characterRecord.secondaryArchetype
        ) {
          nextRecord.secondaryArchetype = '';
          nextRecord.archetypeSkills = {
            primary: character.characterRecord.archetypeSkills?.primary ?? [],
            secondary: []
          };
        }
      }
      if (
        target === 'personalApocalypse' &&
        selection !== character.characterRecord.personalApocalypse
      ) {
        nextRecord.personalApocalypseSpecialAbility = '';
      }
      doSetDraft(new Character(coreGameData, nextRecord));
    },
    [character, coreGameData]
  );

  const updateAgeSelection = useCallback(
    (age: number) => {
      if (!isCoreGameDataReady(coreGameData) || !character) {
        return;
      }
      doSetDraft(
        new Character(coreGameData, {
          ...character.characterRecord,
          age: age
        })
      );
    },
    [character, coreGameData]
  );

  const updateInvestedDevelopmentPoints = useCallback(
    (stat: keyof CharacterStats, points: number) => {
      if (!isCoreGameDataReady(coreGameData) || !character) {
        return;
      }
      const invested = {
        ...character.characterRecord.investedDevelopmentPoints
      };
      const pointsInOtherStats = (
        Object.keys(invested) as (keyof CharacterStats)[]
      ).reduce((sum, key) => (key === stat ? sum : sum + invested[key]), 0);
      const maxForStat = INITIAL_FREE_DEVELOPMENT_POINTS - pointsInOtherStats;
      invested[stat] = Math.max(0, Math.min(Math.floor(points), maxForStat));
      doSetDraft(
        new Character(coreGameData, {
          ...character.characterRecord,
          investedDevelopmentPoints: invested
        })
      );
    },
    [character, coreGameData]
  );

  const updateSkills = useCallback(
    (
      skillName: string,
      source: SkillSelectionSource,
      action: SkillSelectionAction = 'toggle'
    ) => {
      if (!isCoreGameDataReady(coreGameData) || !character) {
        return;
      }

      if (source === 'combat') {
        const combatSkills = character.combatSkills;
        if (combatSkills.includes(skillName)) {
          const nextRecord = {
            ...character.characterRecord,
            combatSkills: combatSkills.filter((name) => name !== skillName)
          };
          doSetDraft(
            new Character(coreGameData, {
              ...nextRecord,
              skills: buildSkillProficiencies(nextRecord)
            })
          );
          return;
        }
        if (combatSkills.length >= MAX_COMBAT_SKILL_SELECTIONS) {
          return;
        }
        const nextRecord = {
          ...character.characterRecord,
          combatSkills: [...combatSkills, skillName]
        };
        doSetDraft(
          new Character(coreGameData, {
            ...nextRecord,
            skills: buildSkillProficiencies(nextRecord)
          })
        );
        return;
      }

      const primarySelected = [...character.primaryArchetypeSkills];
      const secondarySelected = [...character.secondaryArchetypeSkills];

      if (
        source === 'primaryArchetype' ||
        source === 'secondaryArchetype'
      ) {
        const isPrimary = source === 'primaryArchetype';
        const selected = isPrimary ? primarySelected : secondarySelected;
        const archetype = isPrimary
          ? character.primaryArchetype
          : character.secondaryArchetype;
        const isScientist = archetype?.name === SCIENTIST_ARCHETYPE_NAME;
        const selectedIndex = selected.lastIndexOf(skillName);
        const shouldRemove =
          action === 'remove' ||
          (!isScientist && action === 'toggle' && selectedIndex >= 0);

        if (shouldRemove) {
          if (selectedIndex < 0) {
            return;
          }
          selected.splice(selectedIndex, 1);
        } else {
          const canSelectMore = isPrimary
            ? character.canSelectMorePrimaryArchetypeSkills
            : character.canSelectMoreSecondaryArchetypeSkills;
          if (
            !canSelectMore ||
            !(archetype?.skills ?? []).includes(skillName) ||
            (!isScientist && selectedIndex >= 0) ||
            (isScientist &&
              character.getSkillProficiencyLevel(skillName) >=
                MAX_SKILL_PROFICIENCY_LEVEL)
          ) {
            return;
          }
          selected.push(skillName);
        }

        const nextRecord = {
          ...character.characterRecord,
          archetypeSkills: {
            primary: primarySelected,
            secondary: secondarySelected
          }
        };
        doSetDraft(
          new Character(coreGameData, {
            ...nextRecord,
            skills: buildSkillProficiencies(nextRecord)
          })
        );
        return;
      }

      if (source === 'apocalypse') {
        if (character.personalApocalypseSkill === skillName) {
          const nextRecord = {
            ...character.characterRecord,
            personalApocalypseSkill: ''
          };
          doSetDraft(
            new Character(coreGameData, {
              ...nextRecord,
              skills: buildSkillProficiencies(nextRecord)
            })
          );
          return;
        }
        if (
          !character.canSelectMoreApocalypseSkills ||
          !character.isApocalypseSkillEligible(skillName)
        ) {
          return;
        }
        const nextRecord = {
          ...character.characterRecord,
          personalApocalypseSkill: skillName
        };
        doSetDraft(
          new Character(coreGameData, {
            ...nextRecord,
            skills: buildSkillProficiencies(nextRecord)
          })
        );
        return;
      }

      if (source === 'primaryArchetypeSpecialAbility') {
        if (character.primaryArchetypeSpecialAbility === skillName) {
          doSetDraft(
            new Character(coreGameData, {
              ...character.characterRecord,
              primaryArchetypeSpecialAbility: ''
            })
          );
          return;
        }
        if (
          !character.canSelectMorePrimaryArchetypeSpecialAbilities ||
          !character.isPrimaryArchetypeSpecialAbilityEligible(skillName)
        ) {
          return;
        }
        doSetDraft(
          new Character(coreGameData, {
            ...character.characterRecord,
            primaryArchetypeSpecialAbility: skillName
          })
        );
        return;
      }

      if (source === 'apocalypseSpecialAbility') {
        if (character.personalApocalypseSpecialAbility === skillName) {
          doSetDraft(
            new Character(coreGameData, {
              ...character.characterRecord,
              personalApocalypseSpecialAbility: ''
            })
          );
          return;
        }
        if (
          !character.canSelectMoreApocalypseSpecialAbilities ||
          !character.isApocalypseSpecialAbilityEligible(skillName)
        ) {
          return;
        }
        doSetDraft(
          new Character(coreGameData, {
            ...character.characterRecord,
            personalApocalypseSpecialAbility: skillName
          })
        );
        return;
      }

      if (source === 'luckyMutation') {
        if (character.luckyMutation === skillName) {
          doSetDraft(
            new Character(coreGameData, {
              ...character.characterRecord,
              luckyMutation: '',
              psychicPower: '',
              uncannyAbilitySkills: []
            })
          );
          return;
        }
        if (
          !character.canSelectMoreLuckyMutations ||
          !character.isLuckyMutationEligible(skillName)
        ) {
          return;
        }
        doSetDraft(
          new Character(coreGameData, {
            ...character.characterRecord,
            luckyMutation: skillName,
            psychicPower:
              skillName === PSYCHIC_POWER_LUCKY_MUTATION
                ? character.characterRecord.psychicPower
                : '',
            uncannyAbilitySkills:
              skillName === UNCANNY_ABILITIES_LUCKY_MUTATION
                ? character.characterRecord.uncannyAbilitySkills
                : []
          })
        );
        return;
      }

      if (source === 'uncannyAbilitySkill') {
        const selected = [...character.uncannyAbilitySkills];
        const selectedIndex = selected.lastIndexOf(skillName);
        if (action === 'remove') {
          if (selectedIndex < 0) {
            return;
          }
          selected.splice(selectedIndex, 1);
        } else {
          if (
            !character.canSelectMoreUncannyAbilitySkills ||
            character.getSkillProficiencyLevel(skillName) >=
              MAX_SKILL_PROFICIENCY_LEVEL
          ) {
            return;
          }
          selected.push(skillName);
        }
        const nextRecord = {
          ...character.characterRecord,
          uncannyAbilitySkills: selected
        };
        doSetDraft(
          new Character(coreGameData, {
            ...nextRecord,
            skills: buildSkillProficiencies(nextRecord)
          })
        );
        return;
      }

      if (source === 'psychicPower') {
        if (character.psychicPower === skillName) {
          doSetDraft(
            new Character(coreGameData, {
              ...character.characterRecord,
              psychicPower: ''
            })
          );
          return;
        }
        if (
          !character.canSelectMorePsychicPowers ||
          !character.isPsychicPowerEligible(skillName)
        ) {
          return;
        }
        doSetDraft(
          new Character(coreGameData, {
            ...character.characterRecord,
            psychicPower: skillName
          })
        );
        return;
      }

      if (source === 'negativeTrait') {
        const selected = [...character.negativeTraits];
        const selectedIndex = selected.indexOf(skillName);
        if (selectedIndex >= 0) {
          selected.splice(selectedIndex, 1);
          const compensating = character.negativeTraitSkills.slice(
            0,
            selected.length
          );
          const nextRecord = {
            ...character.characterRecord,
            negativeTraits: selected,
            negativeTrait: selected[0] ?? '',
            negativeTraitSkills: compensating,
            negativeTraitRemoved: false
          };
          doSetDraft(
            new Character(coreGameData, {
              ...nextRecord,
              skills: buildSkillProficiencies(nextRecord)
            })
          );
          return;
        }
        if (
          !character.canSelectMoreNegativeTraits ||
          !character.isNegativeTraitEligible(skillName)
        ) {
          return;
        }
        const nextRecord = {
          ...character.characterRecord,
          negativeTraits: [...selected, skillName],
          negativeTrait: selected[0] ?? skillName,
          negativeTraitRemoved: false
        };
        doSetDraft(
          new Character(coreGameData, {
            ...nextRecord,
            skills: buildSkillProficiencies(nextRecord)
          })
        );
        return;
      }

      if (source === 'negativeTraitSkill') {
        const selected = [...character.negativeTraitSkills];
        const selectedIndex = selected.lastIndexOf(skillName);
        const shouldRemove = action === 'remove';
        if (shouldRemove) {
          if (selectedIndex < 0) {
            return;
          }
          selected.splice(selectedIndex, 1);
        } else {
          if (
            !character.canSelectMoreNegativeTraitSkills ||
            character.getSkillProficiencyLevel(skillName) >=
              MAX_SKILL_PROFICIENCY_LEVEL
          ) {
            return;
          }
          selected.push(skillName);
        }
        const nextRecord = {
          ...character.characterRecord,
          negativeTraitSkills: selected
        };
        doSetDraft(
          new Character(coreGameData, {
            ...nextRecord,
            skills: buildSkillProficiencies(nextRecord)
          })
        );
      }
    },
    [character, coreGameData]
  );

  useEffect(() => {
    if (!dataReady || !userId || !characterId || !coreGameData) {
      return;
    }

    const gameData = coreGameData;
    let cancelled = false;

    async function loadCharacter() {
      setLoading(true);
      setError('');
      doSetDraft(null);

      try {
        const characterRecord = await getCharacter(userId, characterId);
        if (cancelled) {
          return;
        }
        doSetDraft(new Character(gameData, characterRecord));
      } catch (reason) {
        if (!cancelled) {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Unable to load character.'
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
    // Reload when the route identity changes or core data first becomes ready.
    // Intentionally omit the coreGameData object identity (new every render).
  }, [
    characterId,
    dataReady,
    userId,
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
    if (!character) {
      return;
    }
    void saveCharacter(
      character.characterRecord.userId,
      character.characterRecord
    );
  }, [character]);

  const includePsychicPowerStep =
    character?.luckyMutation === PSYCHIC_POWER_LUCKY_MUTATION;
  const includeUncannyAbilityStep =
    character?.luckyMutation === UNCANNY_ABILITIES_LUCKY_MUTATION;
  const includeBugOutAdditionalGearStep =
    character?.characterRecord.startingGearMethod !== 'free-choice';

  const creationConfig = useMemo(() => {
    if (!isCoreGameDataReady(coreGameData)) {
      return null;
    }
    return buildCreationConfig(
      coreGameData.archetypes,
      coreGameData.apocalypses,
      coreGameData.ages,
      includePsychicPowerStep,
      includeUncannyAbilityStep,
      includeBugOutAdditionalGearStep
    );
  }, [
    coreGameData,
    dataReady,
    includePsychicPowerStep,
    includeUncannyAbilityStep,
    includeBugOutAdditionalGearStep
  ]);

  const value = useMemo(
    () => ({
      creationConfig,
      character,
      loading: loading || !dataReady || Boolean(coreGameData?.loading),
      error: error || coreGameData?.error || '',
      setDraft,
      updateCreationStage,
      updateMajorSelection,
      updateAgeSelection,
      updateInvestedDevelopmentPoints,
      updateSkills
    }),
    [
      character,
      coreGameData?.error,
      coreGameData?.loading,
      creationConfig,
      dataReady,
      error,
      loading,
      setDraft,
      updateMajorSelection,
      updateCreationStage,
      updateAgeSelection,
      updateInvestedDevelopmentPoints,
      updateSkills
    ]
  );

  return (
    <CharacterCreationContext.Provider value={value}>
      {children}
    </CharacterCreationContext.Provider>
  );
}
