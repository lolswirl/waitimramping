"use client";
import type React from "react";
import { useEffect, useState } from "react";
import { Bar } from "react-chartjs-2";
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from "chart.js";
import { Box, Card, Container, Divider, IconButton, Typography, useTheme } from "@mui/material";
import { v4 as uuidv4 } from "uuid";

import PageHeader from "@components/PageHeader/PageHeader";
import ConfigPanel from "@components/ConfigPanel/ConfigPanel";
import SpellButton from "@components/SpellButtons/SpellButton";
import SpellButtons from "@components/SpellButtons/SpellButtons";
import SwirlButton from "@components/Buttons/SwirlButton";
import CurrentRotationControl from "@components/CurrentRotationControl/CurrentRotationControl";
import TalentsCard from "@components/TalentsCard/TalentsCard";
import HeroTalentsCard from "@components/TalentsCard/HeroTalentsCard";
import StatsCard, { Group, statsSummary, type StatsCardOptions } from "@components/StatsCard/StatsCard";
import { FieldCells, type FieldDef } from "@components/FieldCells/FieldCells";
import { GlassTooltip } from "@components/Glass";
import { ContentCopyTwoTone, DeleteTwoTone, Refresh } from "@components/Icons";
import { CHART_ALPHA, CHART_COLORS, CONTENT_WIDTH, FONT, HAIRLINE_SOFT, ICON, MONO_FONT } from "@components/Theme/tokens";
import { useStoredStats } from "@hooks/useStoredStats";
import { useRotationManager } from "@hooks/useRotationManager";

import type spell from "@data/spells/spell";
import SPELLS from "@data/spells";
import TALENTS from "@data/specs/monk/mistweaver/talents";
import { CLASSES } from "@data/class";
import type { Player } from "@data/specs/monk/mistweaver/calcs";

import { T } from "@util/T";
import { formatNumber, pluralize } from "@util/stringManipulation";
import { getBorderColor, getCardBg } from "../mw-damage/types";
import { modelTftWindow } from "./model";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

type Options = { targets: number; renewingMists: number; surgeStacks: number };

const OPTIONS_FIELDS: FieldDef[] = [
    { key: "targets", label: "enemies", min: 1, stepper: true },
    { key: "renewingMists", label: "renewing mists", min: 0, stepper: true },
    { key: "surgeStacks", label: "surge stacks", min: 0, stepper: true, tooltip: "Harmonic Surge stacks banked before Thunder Focus Tea" },
];

const CASTS: spell[] = [SPELLS.RISING_SUN_KICK, SPELLS.TIGER_PALM, SPELLS.BLACKOUT_KICK, SPELLS.VIVIFY];

const SHORT_NAMES: Record<number, string> = {
    [SPELLS.TIGER_PALM.id]: "TP",
    [SPELLS.BLACKOUT_KICK.id]: "BoK",
    [SPELLS.RISING_SUN_KICK.id]: "RSK",
    [SPELLS.VIVIFY.id]: "Vivify",
};

const MELEE_WINDOW: spell[] = [
    SPELLS.RISING_SUN_KICK,
    SPELLS.TIGER_PALM,
    SPELLS.RISING_SUN_KICK,
    SPELLS.TIGER_PALM,
    SPELLS.RISING_SUN_KICK,
    SPELLS.BLACKOUT_KICK,
    SPELLS.RISING_SUN_KICK,
];
const VIVIFY_WINDOW: spell[] = MELEE_WINDOW.map(() => SPELLS.VIVIFY);

const withIds = (spells: spell[]) => spells.map(s => ({ ...s, uuid: uuidv4() }));
const nameOf = (spells: spell[]) => spells.map(s => SHORT_NAMES[s.id]).join(" ");

const DAMAGE_COLOR = CHART_COLORS.pink;
const HEALING_COLOR = CHART_COLORS.green;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const percent = (value: number, total: number) => `${total > 0 ? Math.round(value / total * 100) : 0}%`;

const ResultCard: React.FC<{ label: string; value: number; detail?: string; color: string }> = ({ label, value, detail, color }) => (
    <Card variant="outlined" sx={{ flex: "1 1 140px", px: 1.5, py: 1.5, display: "flex", flexDirection: "column", gap: 0.5, borderColor: getBorderColor(color), background: getCardBg(color) }}>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
            <Typography variant="h6" sx={{ fontWeight: "bold", color, lineHeight: 1.2 }}>{formatNumber(value, 0)}</Typography>
            {detail && <Typography variant="caption" color="text.secondary">{detail}</Typography>}
        </Box>
    </Card>
);

const Amount: React.FC<{ value: number; total: number; color: string }> = ({ value, total, color }) => (
    <Typography sx={{ fontSize: FONT.small, fontFamily: MONO_FONT, textAlign: "right", color }}>
        {formatNumber(value, 0)} <Box component="span" sx={{ color: "text.disabled" }}>{percent(value, total)}</Box>
    </Typography>
);

const AspectOfHarmony: React.FC<{ title: React.ReactNode; description: React.ReactNode }> = ({ title, description }) => {
    const theme = useTheme();
    const mistweaver = CLASSES.MONK.SPECS.MISTWEAVER;

    const [options, setOptions] = useState<Options>({ targets: 1, renewingMists: 4, surgeStacks: 0 });

    const {
        currentRotation,
        rotations,
        addSpellToRotation,
        removeSpellFromRotation,
        finalizeRotation,
        clearCurrentRotation,
        clearAllRotations,
        removeRotation,
        setCurrentRotation,
        setRotations,
        onReorderRotation,
        hasRotations,
    } = useRotationManager({ generateRotationName: nameOf });

    // biome-ignore lint/correctness/useExhaustiveDependencies: seeds once on mount
    useEffect(() => {
        setCurrentRotation(withIds(MELEE_WINDOW));
        setRotations([
            { id: uuidv4(), name: nameOf(MELEE_WINDOW), steps: withIds(MELEE_WINDOW) },
            { id: uuidv4(), name: nameOf(VIVIFY_WINDOW), steps: withIds(VIVIFY_WINDOW) },
        ]);
    }, []);

    const [specTalents, setSpecTalents] = useState(new Map<spell, boolean>([
        [TALENTS.WAY_OF_THE_CRANE, true],
        [TALENTS.CRANE_STYLE, true],
        [TALENTS.EMPERORS_ELIXIR, true],
        [TALENTS.FOCUSED_THUNDER, false],
        [SPELLS.CHI_JI, false],
        [TALENTS.JADE_BOND, false],
    ]));
    const [heroTalents, setHeroTalents] = useState(new Map<spell, boolean>([[TALENTS.HARMONIC_GAMBIT, true], [TALENTS.HARMONIC_SURGE, true]]));
    const classTalents = mistweaver.defaultTalents!.class;

    const [stats, setStats] = useState<StatsCardOptions>({ ...mistweaver.stats });
    const statsReady = useStoredStats(mistweaver, undefined, restored => setStats(prev => ({ ...prev, ...restored })));

    const player: Player = {
        stats,
        talents: new Map([...mistweaver.defaultTalents!.spec, ...classTalents, ...specTalents, ...heroTalents, [TALENTS.RUSHING_WIND_KICK, false]]),
        corePassives: mistweaver.corePassives,
    };

    const handleOptionsChange = (updater: (prev: Options) => Options) => {
        const next = updater(options);
        setOptions({ ...next, surgeStacks: Math.min(next.surgeStacks, TALENTS.HARMONIC_SURGE.maxStacks) });
    };

    const { targets, renewingMists, surgeStacks } = options;
    const model = (steps: spell[]) => {
        const casts = modelTftWindow(steps, player, targets, renewingMists, surgeStacks);
        const damage = sum(casts.map(c => c.damage));
        const healing = sum(casts.map(c => c.healing));
        return { casts, damage, healing, drawn: damage + healing };
    };

    const current = model(currentRotation);
    const saved = rotations.map(rotation => ({ rotation, ...model(rotation.steps) }));

    const chartData = {
        labels: current.casts.map((c, i) => {
            const notes = [c.stacks !== undefined ? `${c.stacks} ToTM` : "", c.stomp ? "Stomp" : "", c.surge ? `${c.surge} Surge` : ""].filter(Boolean).join(", ");
            return `${i + 1}. ${SHORT_NAMES[c.spell.id]}${notes ? ` (${notes})` : ""}`.toLowerCase();
        }),
        datasets: [
            {
                label: T("Damage"),
                data: current.casts.map(c => c.damage),
                backgroundColor: `${DAMAGE_COLOR}${CHART_ALPHA.bar}`,
                borderColor: DAMAGE_COLOR,
                borderWidth: 1,
            },
            {
                label: T("Healing"),
                data: current.casts.map(c => c.healing),
                backgroundColor: `${HEALING_COLOR}${CHART_ALPHA.bar}`,
                borderColor: HEALING_COLOR,
                borderWidth: 1,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            tooltip: {
                mode: "index" as const,
                intersect: false,
                callbacks: {
                    label: (context: any) => ` ${context.dataset.label}: ${formatNumber(context.parsed.y, 0)}`,
                },
            },
        },
        scales: {
            x: { stacked: true, grid: { color: theme.custom.chart.gridColor } },
            y: { stacked: true, beginAtZero: true, title: { display: true, text: T("Vitality Drawn") }, grid: { color: theme.custom.chart.gridColor } },
        },
    };

    const activeTalents = [...specTalents.values(), ...heroTalents.values()].filter(Boolean).length;

    return (
        <Container sx={{ display: "flex", flexDirection: "column", gap: 1, alignItems: "center", justifyContent: "center", mb: 3 }}>
            <PageHeader title={title} subtitle={description} marginBottom={0} />

            <Box sx={{ width: "100%", maxWidth: CONTENT_WIDTH.wide }}>
                <ConfigPanel
                    accent={mistweaver.color}
                    sections={[
                        {
                            key: "options",
                            title: "options",
                            summary: `${targets} ${pluralize(targets, "enemy", "enemies")}, ${renewingMists} ${pluralize(renewingMists, "rem")}, ${surgeStacks} surge`,
                            content: <FieldCells fields={OPTIONS_FIELDS} options={options} onOptionsChange={handleOptionsChange} />,
                        },
                        {
                            key: "stats",
                            title: "stats",
                            summary: statsReady ? statsSummary(stats) : "",
                            content: (
                                <Group>
                                    <StatsCard loading={!statsReady} options={stats} onOptionsChange={setStats} spec={mistweaver} />
                                </Group>
                            ),
                        },
                        {
                            key: "talents",
                            title: "talents",
                            summary: `${activeTalents} active`,
                            content: (
                                <Group>
                                    <TalentsCard label="Spec" options={specTalents} color={mistweaver.color} onChange={(t, c) => setSpecTalents(prev => new Map(prev).set(t, c))} />
                                    <HeroTalentsCard label="Hero" options={heroTalents} onChange={(t, c) => setHeroTalents(prev => new Map(prev).set(t, c))} />
                                </Group>
                            ),
                        },
                    ]}
                />
            </Box>

            <Card variant="outlined" sx={{ width: "100%", maxWidth: CONTENT_WIDTH.wide }}>
                <Box sx={{ p: 2 }}>
                    <SpellButtons spells={CASTS} addSpellToTable={addSpellToRotation} />
                </Box>
                <Divider />
                <Box sx={{ p: 2 }}>
                    <CurrentRotationControl
                        currentRotation={currentRotation}
                        onRemoveSpell={removeSpellFromRotation}
                        onFinalizeRotation={() => finalizeRotation()}
                        onClearCurrentRotation={clearCurrentRotation}
                        onClearAllRotations={clearAllRotations}
                        hasRotations={hasRotations}
                        onReorderRotation={onReorderRotation}
                    >
                        <SwirlButton color="success" onClick={() => setCurrentRotation(withIds(MELEE_WINDOW))} startIcon={<Refresh />}>
                            {T("Default")}
                        </SwirlButton>
                    </CurrentRotationControl>
                </Box>
                <Divider />
                <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
                    <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                        <ResultCard label={T("drawn as damage")} value={current.damage} detail={percent(current.damage, current.drawn)} color={DAMAGE_COLOR} />
                        <ResultCard label={T("drawn as healing")} value={current.healing} detail={percent(current.healing, current.drawn)} color={HEALING_COLOR} />
                        <ResultCard label={T("total drawn")} value={current.drawn} detail={`${currentRotation.length} ${pluralize(currentRotation.length, "cast")}`} color={CHART_COLORS.lavender} />
                    </Box>
                    <Box sx={{ height: 400, width: "100%" }}>
                        <Bar data={chartData} options={chartOptions} />
                    </Box>
                </Box>
            </Card>

            {saved.length > 0 && (
                <Card variant="outlined" sx={{ width: "100%", maxWidth: CONTENT_WIDTH.wide }}>
                    <Box sx={{ display: "grid", gridTemplateColumns: "1fr 120px 120px 90px 64px", gap: 1, px: 2, py: 1.5, alignItems: "center" }}>
                        {["saved rotations", "damage", "healing", "total", ""].map((label, i) => (
                            <Typography key={label || i} sx={{ fontSize: FONT.micro, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: "text.disabled", textAlign: i === 0 ? "left" : "right" }}>
                                {label}
                            </Typography>
                        ))}
                    </Box>
                    {saved.map(({ rotation, damage, healing, drawn }) => {
                        const length = drawn > 0 ? 100 : 0;
                        const split = drawn > 0 ? damage / drawn * 100 : 0;
                        return (
                            <Box
                                key={rotation.id}
                                sx={{
                                    display: "grid",
                                    gridTemplateColumns: "1fr 120px 120px 90px 64px",
                                    gap: 1,
                                    px: 2,
                                    py: 1,
                                    alignItems: "center",
                                    borderTop: `1px solid ${HAIRLINE_SOFT}`,
                                    background: `linear-gradient(90deg, ${DAMAGE_COLOR}26 0%, ${DAMAGE_COLOR}26 ${split}%, ${HEALING_COLOR}26 ${split}%, ${HEALING_COLOR}26 ${length}%, transparent ${length}%)`,
                                }}
                            >
                                <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                                    {rotation.steps.map(step => <SpellButton key={step.uuid} selectedSpell={step} size={ICON.sm} />)}
                                </Box>
                                <Amount value={damage} total={drawn} color={DAMAGE_COLOR} />
                                <Amount value={healing} total={drawn} color={HEALING_COLOR} />
                                <Typography sx={{ fontSize: FONT.small, fontFamily: MONO_FONT, textAlign: "right" }}>{formatNumber(drawn, 0)}</Typography>
                                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                                    <GlassTooltip title="copy to current">
                                        <IconButton size="small" onClick={() => setCurrentRotation(withIds(rotation.steps))}>
                                            <ContentCopyTwoTone fontSize="small" />
                                        </IconButton>
                                    </GlassTooltip>
                                    <GlassTooltip title="delete">
                                        <IconButton size="small" onClick={() => removeRotation(rotation.id)}>
                                            <DeleteTwoTone fontSize="small" />
                                        </IconButton>
                                    </GlassTooltip>
                                </Box>
                            </Box>
                        );
                    })}
                </Card>
            )}
        </Container>
    );
};

export default AspectOfHarmony;
