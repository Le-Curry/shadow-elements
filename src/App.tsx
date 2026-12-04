/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {ArcadeChampion} from './components/ArcadeChampion';
import {FighterSelect, OpponentChoice} from './components/FighterSelect';
import {GauntletLadder} from './components/GauntletLadder';
import {MatchArena} from './components/MatchArena';
import {TitleScreen} from './components/TitleScreen';
import {
  loadTouchUiPreference,
  saveTouchUiPreference,
  TouchUiPreference,
} from './components/TouchControls';
import {
  ARCADE_CONTINUES,
  BASE_ARENA_IDS,
  DEFAULT_DUMMY_PERKS,
  DEFAULT_P1_PERKS,
  DEFAULT_P2_PERKS,
  ELEMENTAL_MASTER_STYLES,
  MARTIAL_PERK_LIST,
  PLAYABLE_STYLES,
  ROUND_FORMAT_OPTIONS,
} from './game/constants';
import {sound} from './game/sound';
import {
  KeybindConfig,
  loadComboHudMode,
  loadKeybinds,
  saveComboHudMode,
  saveKeybinds,
} from './game/keybinds';
import {
  applyMatchStatDeltas,
  loadStats,
  recordArcadeClearStat,
  resetAllStats,
} from './game/stats';
import {
  AIDifficultyLevel,
  ArcadeRunState,
  ArcadeStage,
  ArenaSelection,
  ArenaStageId,
  ComboHudMode,
  MartialPerkId,
  MatchMode,
  PendingStatDeltas,
  PlayableElementStyle,
  PlayerStats,
  RoundFormat,
  WeaponEnchantment,
} from './game/types';

const ALL_ENCHANTMENTS: WeaponEnchantment[] = [
  'lifesteal',
  'overcharge',
  'iron_will',
];

function pickRandomStyle(includeVoid = false): PlayableElementStyle {
  const pool: PlayableElementStyle[] = includeVoid
    ? PLAYABLE_STYLES
    : ELEMENTAL_MASTER_STYLES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickRandomEnchantment(): WeaponEnchantment {
  return ALL_ENCHANTMENTS[Math.floor(Math.random() * ALL_ENCHANTMENTS.length)];
}

function pickRandomPerks(): [MartialPerkId, MartialPerkId] {
  const pool = [...MARTIAL_PERK_LIST];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [pool[0], pool[1]];
}

function pickRandomArena(voidUnlocked: boolean): ArenaStageId {
  const pool: ArenaStageId[] = voidUnlocked
    ? [...BASE_ARENA_IDS, 'void_eclipse']
    : [...BASE_ARENA_IDS];
  return pool[Math.floor(Math.random() * pool.length)];
}

function buildArcadeStages(playerStyle: PlayableElementStyle): ArcadeStage[] {
  const masters = ELEMENTAL_MASTER_STYLES.filter((s) => s !== playerStyle);
  for (let i = masters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [masters[i], masters[j]] = [masters[j], masters[i]];
  }
  const ladderPlayables: PlayableElementStyle[] = masters.slice(0, 4);

  return [
    ...ladderPlayables.map((style, idx) => ({
      stageNumber: (idx + 1) as 1 | 2 | 3 | 4,
      style,
      enchantment: pickRandomEnchantment(),
      perks: pickRandomPerks(),
      difficulty: idx + 1,
      isBoss: false,
    })),
    {
      stageNumber: 5,
      style: 'void',
      enchantment: pickRandomEnchantment(),
      perks: pickRandomPerks(),
      difficulty: 5,
      isBoss: true,
    },
  ];
}

export default function App() {
  const [screen, setScreen] = useState<'title' | 'select' | 'match'>('title');
  const [matchMode, setMatchMode] = useState<MatchMode>('versus');
  const [playerStyle, setPlayerStyle] = useState<PlayableElementStyle>('fire');
  const [playerEnchantment, setPlayerEnchantment] =
    useState<WeaponEnchantment>('lifesteal');
  const [p1Perks, setP1Perks] =
    useState<[MartialPerkId, MartialPerkId]>(DEFAULT_P1_PERKS);
  const [opponentChoice, setOpponentChoice] = useState<OpponentChoice>('water');
  const [aiEnchantment, setAiEnchantment] = useState<WeaponEnchantment>(() =>
    pickRandomEnchantment(),
  );
  const [aiPerks, setAiPerks] = useState<[MartialPerkId, MartialPerkId]>(() =>
    pickRandomPerks(),
  );
  const [dummyStyle, setDummyStyle] = useState<PlayableElementStyle>('earth');
  const [dummyEnchantment, setDummyEnchantment] =
    useState<WeaponEnchantment>('iron_will');
  const [dummyPerks, setDummyPerks] =
    useState<[MartialPerkId, MartialPerkId]>(DEFAULT_DUMMY_PERKS);
  const [p2Style, setP2Style] = useState<PlayableElementStyle>('wind');
  const [p2Enchantment, setP2Enchantment] =
    useState<WeaponEnchantment>('overcharge');
  const [p2Perks, setP2Perks] =
    useState<[MartialPerkId, MartialPerkId]>(DEFAULT_P2_PERKS);
  const [arenaSelection, setArenaSelection] =
    useState<ArenaSelection>('sunset');
  const [activeArena, setActiveArena] = useState<ArenaStageId>('sunset');
  const [roundFormat, setRoundFormat] = useState<RoundFormat>(3);
  const [aiDifficultyLevel, setAiDifficultyLevel] =
    useState<AIDifficultyLevel>('master');
  const [activeOpponentStyle, setActiveOpponentStyle] =
    useState<PlayableElementStyle>('water');
  const [arcadeRun, setArcadeRun] = useState<ArcadeRunState | null>(null);
  const [stats, setStats] = useState<PlayerStats>(() => loadStats());
  const [keybinds, setKeybinds] = useState<KeybindConfig>(() => loadKeybinds());
  const [sfxVolume, setSfxVolume] = useState<number>(() => sound.getVolume());
  const [musicVolume, setMusicVolume] = useState<number>(() =>
    sound.getMusicVolume(),
  );
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [touchUiMode, setTouchUiMode] = useState<TouchUiPreference>(() =>
    loadTouchUiPreference(),
  );
  const [comboHudMode, setComboHudMode] = useState<ComboHudMode>(() =>
    loadComboHudMode(),
  );

  const handleUpdateKeybinds = useCallback((next: KeybindConfig) => {
    saveKeybinds(next);
    setKeybinds(next);
  }, []);

  const handleChangeTouchUiMode = useCallback((next: TouchUiPreference) => {
    saveTouchUiPreference(next);
    setTouchUiMode(next);
  }, []);

  const handleChangeComboHudMode = useCallback((next: ComboHudMode) => {
    saveComboHudMode(next);
    setComboHudMode(next);
  }, []);

  const handleSelectModeFromTitle = useCallback(
    (mode: MatchMode) => {
      sound.unlock();
      if (mode !== 'training' && stats.arcadeClears.length === 0) {
        setPlayerStyle((prev) => (prev === 'void' ? 'fire' : prev));
        setP2Style((prev) => (prev === 'void' ? 'wind' : prev));
        setOpponentChoice((prev) => (prev === 'void' ? 'water' : prev));
      }
      setMatchMode(mode);
      setScreen('select');
    },
    [stats.arcadeClears.length],
  );

  const handleRecordMatchStats = useCallback((deltas: PendingStatDeltas) => {
    setStats((prev) => applyMatchStatDeltas(prev, deltas));
  }, []);

  const handleResetStats = useCallback(() => {
    setStats(resetAllStats());
  }, []);

  // Safely unlock Web Audio API on the player's very first keypress, touch, or click
  useEffect(() => {
    const handleUnlock = () => {
      sound.unlock();
    };
    window.addEventListener('keydown', handleUnlock, {once: true});
    window.addEventListener('touchstart', handleUnlock, {
      once: true,
      passive: true,
    });
    window.addEventListener('pointerdown', handleUnlock, {once: true});
    return () => {
      window.removeEventListener('keydown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
      window.removeEventListener('pointerdown', handleUnlock);
    };
  }, []);

  const toggleMute = useCallback(() => {
    sound.unlock();
    const next = !sound.isMuted();
    sound.setMuted(next);
    setMuted(sound.isMuted());
    setSfxVolume(sound.getVolume());
    setMusicVolume(sound.getMusicVolume());
  }, []);

  const handleChangeSfxVolume = useCallback((nextVolume: number) => {
    sound.unlock();
    sound.setVolume(nextVolume);
    setSfxVolume(sound.getVolume());
    setMuted(sound.isMuted());
  }, []);

  const handleChangeMusicVolume = useCallback((nextVolume: number) => {
    sound.unlock();
    sound.setMusicVolume(nextVolume);
    setMusicVolume(sound.getMusicVolume());
    setMuted(sound.isMuted());
  }, []);

  const handleSelectOpponent = (choice: OpponentChoice) => {
    setOpponentChoice(choice);
    setAiEnchantment(pickRandomEnchantment());
    setAiPerks(pickRandomPerks());
  };

  const createNewArcadeRun = useCallback(
    (
      style: PlayableElementStyle,
      enchantment: WeaponEnchantment,
      perks: [MartialPerkId, MartialPerkId],
      difficultyLevel: AIDifficultyLevel,
    ): ArcadeRunState => ({
      playerStyle: style,
      playerEnchantment: enchantment,
      playerPerks: perks,
      aiDifficultyLevel: difficultyLevel,
      stages: buildArcadeStages(style),
      currentStageIndex: 0,
      continuesRemaining: ARCADE_CONTINUES,
      completedStages: [],
      screen: 'ladder',
    }),
    [],
  );

  const handleStartMatch = () => {
    sound.unlock();
    const voidUnlocked = stats.arcadeClears.length > 0;
    const resolvedPlayerStyle: PlayableElementStyle =
      matchMode !== 'training' && playerStyle === 'void' && !voidUnlocked
        ? 'fire'
        : playerStyle;
    if (resolvedPlayerStyle !== playerStyle) {
      setPlayerStyle(resolvedPlayerStyle);
    }

    if (matchMode === 'arcade') {
      setArcadeRun(
        createNewArcadeRun(
          resolvedPlayerStyle,
          playerEnchantment,
          p1Perks,
          aiDifficultyLevel,
        ),
      );
      setScreen('match');
      return;
    }
    const resolvedArena =
      arenaSelection === 'random'
        ? pickRandomArena(voidUnlocked)
        : arenaSelection === 'void_eclipse' && !voidUnlocked
          ? 'sunset'
          : arenaSelection;
    setActiveArena(resolvedArena);

    if (matchMode === 'training') {
      setScreen('match');
      return;
    }
    if (matchMode === 'local_pvp') {
      if (p2Style === 'void' && !voidUnlocked) {
        setP2Style('wind');
      }
      setScreen('match');
      return;
    }
    if (matchMode === 'survival') {
      const others = ELEMENTAL_MASTER_STYLES.filter(
        (s) => s !== resolvedPlayerStyle,
      );
      const firstOpponent =
        others[Math.floor(Math.random() * others.length)] ??
        pickRandomStyle(false);
      setActiveOpponentStyle(firstOpponent);
      setAiEnchantment(pickRandomEnchantment());
      setAiPerks(pickRandomPerks());
      setScreen('match');
      return;
    }
    const resolved =
      opponentChoice === 'random'
        ? pickRandomStyle(voidUnlocked)
        : opponentChoice === 'void' && !voidUnlocked
          ? 'water'
          : opponentChoice;
    setActiveOpponentStyle(resolved);
    setScreen('match');
  };

  const handleExitToSelect = useCallback(() => {
    if (matchMode === 'versus' || matchMode === 'survival') {
      setAiEnchantment(pickRandomEnchantment());
      setAiPerks(pickRandomPerks());
    }
    setArcadeRun(null);
    setScreen('select');
  }, [matchMode]);

  const handleArcadeStartNextMatch = useCallback(() => {
    sound.unlock();
    setArcadeRun((prev) => (prev ? {...prev, screen: 'match'} : null));
  }, []);

  const handleArcadeStageWin = useCallback(() => {
    const isFinalClear =
      arcadeRun !== null &&
      arcadeRun.currentStageIndex >= arcadeRun.stages.length - 1;
    if (isFinalClear && arcadeRun) {
      setStats((prev) =>
        recordArcadeClearStat(
          prev,
          arcadeRun.playerStyle,
          arcadeRun.aiDifficultyLevel,
        ),
      );
    }
    setArcadeRun((prev) => {
      if (!prev) return null;
      const stage = prev.stages[prev.currentStageIndex];
      const completed = prev.completedStages.includes(stage.stageNumber)
        ? prev.completedStages
        : [...prev.completedStages, stage.stageNumber];
      if (prev.currentStageIndex >= prev.stages.length - 1) {
        return {
          ...prev,
          completedStages: completed,
          screen: 'champion',
        };
      }
      return {
        ...prev,
        completedStages: completed,
        currentStageIndex: prev.currentStageIndex + 1,
        screen: 'ladder',
      };
    });
  }, [arcadeRun]);

  const handleArcadeUseContinue = useCallback(() => {
    setArcadeRun((prev) =>
      prev
        ? {
            ...prev,
            continuesRemaining: Math.max(0, prev.continuesRemaining - 1),
          }
        : null,
    );
  }, []);

  const handleArcadeRestartRun = useCallback(() => {
    sound.unlock();
    setArcadeRun((prev) => {
      const style = prev?.playerStyle ?? playerStyle;
      const ench = prev?.playerEnchantment ?? playerEnchantment;
      const perks = prev?.playerPerks ?? p1Perks;
      const diff = prev?.aiDifficultyLevel ?? aiDifficultyLevel;
      return createNewArcadeRun(style, ench, perks, diff);
    });
  }, [
    aiDifficultyLevel,
    createNewArcadeRun,
    p1Perks,
    playerEnchantment,
    playerStyle,
  ]);

  if (screen === 'match' && matchMode === 'arcade' && arcadeRun) {
    if (arcadeRun.screen === 'champion') {
      return (
        <ArcadeChampion
          run={arcadeRun}
          onPlayAgain={handleArcadeRestartRun}
          onExitToMenu={handleExitToSelect}
          muted={muted}
          onToggleMute={toggleMute}
        />
      );
    }

    if (arcadeRun.screen === 'ladder') {
      return (
        <GauntletLadder
          run={arcadeRun}
          onStartNextMatch={handleArcadeStartNextMatch}
          onExitToMenu={handleExitToSelect}
          muted={muted}
          onToggleMute={toggleMute}
        />
      );
    }

    const activeStage = arcadeRun.stages[arcadeRun.currentStageIndex];
    return (
      <MatchArena
        key={`arcade-stage-${activeStage.stageNumber}`}
        mode="arcade"
        arena={activeStage.isBoss ? 'void_eclipse' : 'sunset'}
        p1Style={arcadeRun.playerStyle}
        p2Style={activeStage.style}
        p1Enchantment={arcadeRun.playerEnchantment}
        p2Enchantment={activeStage.enchantment}
        p1Perks={arcadeRun.playerPerks}
        p2Perks={activeStage.perks}
        arcadeStage={activeStage.stageNumber}
        isBoss={activeStage.isBoss}
        aiDifficulty={activeStage.difficulty}
        aiDifficultyLevel={arcadeRun.aiDifficultyLevel}
        roundsToWin={2}
        continuesRemaining={arcadeRun.continuesRemaining}
        onArcadeStageWin={handleArcadeStageWin}
        onArcadeUseContinue={handleArcadeUseContinue}
        onArcadeRestartRun={handleArcadeRestartRun}
        onRecordStats={handleRecordMatchStats}
        sfxVolume={sfxVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        musicVolume={musicVolume}
        onChangeMusicVolume={handleChangeMusicVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode={touchUiMode}
        onChangeTouchUiMode={handleChangeTouchUiMode}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
        highestComboRecord={stats.highestCombo}
        keybinds={keybinds}
        onUpdateKeybinds={handleUpdateKeybinds}
        onExitToSelect={handleExitToSelect}
      />
    );
  }

  if (screen === 'match') {
    const p2MatchStyle =
      matchMode === 'training'
        ? dummyStyle
        : matchMode === 'local_pvp'
          ? p2Style
          : activeOpponentStyle;
    const p2MatchEnchantment =
      matchMode === 'training'
        ? dummyEnchantment
        : matchMode === 'local_pvp'
          ? p2Enchantment
          : aiEnchantment;
    const p2MatchPerks =
      matchMode === 'training'
        ? dummyPerks
        : matchMode === 'local_pvp'
          ? p2Perks
          : aiPerks;
    const resolvedRoundsToWin =
      matchMode === 'survival'
        ? 1
        : (ROUND_FORMAT_OPTIONS.find((opt) => opt.id === roundFormat)
            ?.roundsToWin ?? 2);

    return (
      <MatchArena
        mode={matchMode}
        arena={activeArena}
        p1Style={playerStyle}
        p2Style={p2MatchStyle}
        p1Enchantment={playerEnchantment}
        p2Enchantment={p2MatchEnchantment}
        p1Perks={p1Perks}
        p2Perks={p2MatchPerks}
        aiDifficultyLevel={aiDifficultyLevel}
        roundsToWin={resolvedRoundsToWin}
        onRecordStats={
          matchMode === 'versus' || matchMode === 'survival'
            ? handleRecordMatchStats
            : undefined
        }
        sfxVolume={sfxVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        musicVolume={musicVolume}
        onChangeMusicVolume={handleChangeMusicVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode={touchUiMode}
        onChangeTouchUiMode={handleChangeTouchUiMode}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
        highestComboRecord={stats.highestCombo}
        keybinds={keybinds}
        onUpdateKeybinds={handleUpdateKeybinds}
        onExitToSelect={handleExitToSelect}
      />
    );
  }

  if (screen === 'title') {
    return (
      <TitleScreen
        onSelectMode={handleSelectModeFromTitle}
        arenaSelection={arenaSelection}
        selectedStyle={playerStyle}
        p2Style={p2Style}
        stats={stats}
        onResetStats={handleResetStats}
        keybinds={keybinds}
        onUpdateKeybinds={handleUpdateKeybinds}
        sfxVolume={sfxVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        musicVolume={musicVolume}
        onChangeMusicVolume={handleChangeMusicVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode={touchUiMode}
        onChangeTouchUiMode={handleChangeTouchUiMode}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
      />
    );
  }

  return (
    <FighterSelect
      mode={matchMode}
      onBackToTitle={() => setScreen('title')}
      selectedStyle={playerStyle}
      onSelectStyle={setPlayerStyle}
      selectedEnchantment={playerEnchantment}
      onSelectEnchantment={setPlayerEnchantment}
      p1Perks={p1Perks}
      onChangeP1Perks={setP1Perks}
      opponentChoice={opponentChoice}
      onSelectOpponent={handleSelectOpponent}
      aiEnchantment={aiEnchantment}
      aiPerks={aiPerks}
      dummyStyle={dummyStyle}
      onSelectDummyStyle={setDummyStyle}
      dummyEnchantment={dummyEnchantment}
      onSelectDummyEnchantment={setDummyEnchantment}
      dummyPerks={dummyPerks}
      onChangeDummyPerks={setDummyPerks}
      p2Style={p2Style}
      onSelectP2Style={setP2Style}
      p2Enchantment={p2Enchantment}
      onSelectP2Enchantment={setP2Enchantment}
      p2Perks={p2Perks}
      onChangeP2Perks={setP2Perks}
      arenaSelection={arenaSelection}
      onSelectArena={setArenaSelection}
      roundFormat={roundFormat}
      onSelectRoundFormat={setRoundFormat}
      aiDifficultyLevel={aiDifficultyLevel}
      onSelectAiDifficultyLevel={setAiDifficultyLevel}
      stats={stats}
      keybinds={keybinds}
      onUpdateKeybinds={handleUpdateKeybinds}
      sfxVolume={sfxVolume}
      onChangeSfxVolume={handleChangeSfxVolume}
      musicVolume={musicVolume}
      onChangeMusicVolume={handleChangeMusicVolume}
      muted={muted}
      onToggleMute={toggleMute}
      touchUiMode={touchUiMode}
      onChangeTouchUiMode={handleChangeTouchUiMode}
      comboHudMode={comboHudMode}
      onChangeComboHudMode={handleChangeComboHudMode}
      onStartMatch={handleStartMatch}
    />
  );
}
