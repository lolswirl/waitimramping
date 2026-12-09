import type spell from "@data/spells/spell";
import SPELLS from "@data/spells";
import TALENTS from "@data/specs/monk/mistweaver/talents";
import {
    calculateGustOfMists,
    calculateSpellDamage,
    calculateSpellHealing,
    getAncientTeachingsArmorModifier,
    isTalentEnabled,
    type Player,
} from "@data/specs/monk/mistweaver/calcs";

// damage only draws with harmonic gambit
export const DAMAGE_DRAW = 0.2;
export const HEALING_DRAW = 0.4;

const CHIJI_GUSTS = 6;

export type CastDraw = { spell: spell; stacks?: number; surge?: number; stomp: boolean; damage: number; healing: number };

export const modelTftWindow = (sequence: spell[], player: Player, targets: number, renewingMists: number, startingSurgeStacks: number): CastDraw[] => {
    const has = (talent: spell) => isTalentEnabled(player.talents, talent);
    const armor = getAncientTeachingsArmorModifier();
    const physical = (s: spell) => calculateSpellDamage(s, player) * armor;

    const wayOfTheCrane = TALENTS.WAY_OF_THE_CRANE;
    const tigerPalmHits = has(wayOfTheCrane) ? wayOfTheCrane.effects.tigerPalmHits : 1;
    const cleaveTargets = has(wayOfTheCrane) ? Math.min(targets - 1, 2) : 0;
    const maxStacks = TALENTS.TEACHINGS_OF_THE_MONASTERY.maxStacks;

    const craneStyle = TALENTS.CRANE_STYLE;
    const rskGusts = has(craneStyle) ? craneStyle.effects.risingSunKickGOM : 0;
    // chance-weighted
    const bokGusts = has(craneStyle) ? craneStyle.effects.blackoutKickGOM * craneStyle.effects.gomChance : 0;

    const gust = calculateGustOfMists(player);
    const chiJiGust = has(SPELLS.CHI_JI)
        ? gust * CHIJI_GUSTS * (1 + (has(TALENTS.JADE_BOND) ? TALENTS.JADE_BOND.effects.gustIncrease : 0))
        : 0;

    let stomps = 0;
    if (has(TALENTS.EMPERORS_ELIXIR)) stomps = has(TALENTS.FOCUSED_THUNDER) ? TALENTS.FOCUSED_THUNDER.effects.tftCharges : 1;
    const stompDamage = calculateSpellDamage(TALENTS.JADEFIRE_STOMP, player) * Math.min(targets, TALENTS.JADEFIRE_STOMP.targets);

    const harmonicSurge = TALENTS.HARMONIC_SURGE;
    // harmonic gambit doesn't cover surge's damage, so only its healing draws
    const surgeHealing = calculateSpellHealing(harmonicSurge, player) * harmonicSurge.targets.healing;
    let surgeStacks = has(harmonicSurge) ? startingSurgeStacks : 0;

    let stacks = 0;
    return sequence.map(cast => {
        let damage = 0;
        let healing = 0;
        let stomp = false;
        let consumed: number | undefined;
        let surge: number | undefined;

        if (cast.id === SPELLS.TIGER_PALM.id) {
            damage = physical(SPELLS.TIGER_PALM) * tigerPalmHits;
            stacks = Math.min(maxStacks, stacks + tigerPalmHits);
            if (surgeStacks > 0) {
                healing = surgeStacks * surgeHealing;
                surge = surgeStacks;
                surgeStacks = 0;
            }
        } else if (cast.id === SPELLS.BLACKOUT_KICK.id) {
            const waves = 1 + stacks;
            damage = physical(SPELLS.BLACKOUT_KICK) * waves * (1 + cleaveTargets * wayOfTheCrane.effects.blackoutKickEffectiveness);
            healing = waves * (bokGusts * gust + chiJiGust);
            consumed = stacks;
            stacks = 0;
        } else if (cast.id === SPELLS.RISING_SUN_KICK.id) {
            damage = physical(SPELLS.RISING_SUN_KICK);
            healing = rskGusts * gust + chiJiGust;
            if (has(harmonicSurge)) surgeStacks = Math.min(harmonicSurge.maxStacks, surgeStacks + 1);
            if (stomps > 0) {
                stomps--;
                stomp = true;
                damage += stompDamage;
            }
        } else if (cast.id === SPELLS.VIVIFY.id) {
            healing = calculateSpellHealing(SPELLS.VIVIFY, player)
                + calculateSpellHealing(TALENTS.INVIGORATING_MISTS, player) * renewingMists;
        }

        return { spell: cast, stacks: consumed, surge, stomp, damage: has(TALENTS.HARMONIC_GAMBIT) ? damage * DAMAGE_DRAW : 0, healing: healing * HEALING_DRAW };
    });
};
