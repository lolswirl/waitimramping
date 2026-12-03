import TALENTS from "@data/specs/monk/mistweaver/talents";

interface UnityWithinResult {
    sotbo: number;
    cotwt: number;
    fotrc: number;
    total: number;
    spellpower: number;
}

export const calculateUnityWithin = (targets: number, unityWithin: boolean): UnityWithinResult => {
    const unityWithinEffectiveness = 1 + TALENTS.UNITY_WITHIN.effects.effectiveness;
    const unityWithinMultiplier = unityWithin ? unityWithinEffectiveness : 1;

    const sotbo = TALENTS.STRENGTH_OF_THE_BLACK_OX;
    const sotboTargetsHit = Math.min(targets, sotbo.targets);
    const sotboAbsorb = (sotboTargetsHit - 1) * (sotbo.coeff * unityWithinMultiplier)
        + 1 * (sotbo.coeff * unityWithinMultiplier * TALENTS.STAMPEDE_OF_THE_ANCIENTS.effects.mainTargetIncrease);

    const cotwt = TALENTS.COURAGE_OF_THE_WHITE_TIGER;
    const cotwtHeal = cotwt.coeff.healing * unityWithinMultiplier;

    const fotrc = TALENTS.FLIGHT_OF_THE_RED_CRANE;
    const fotrcTargetsHit = Math.min(targets, fotrc.targets);
    const fotrcHeal = fotrc.coeff * unityWithinEffectiveness * fotrcTargetsHit; // only accessible through unity within

    const totalSpCoeff = sotboAbsorb + cotwtHeal + fotrcHeal;

    return {
        sotbo: sotboAbsorb,
        cotwt: cotwtHeal,
        fotrc: fotrcHeal,
        total: totalSpCoeff,
        spellpower: totalSpCoeff,
    };
};

export default calculateUnityWithin;