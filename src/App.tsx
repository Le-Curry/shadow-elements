/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {ArcadeChampion} from './components/ArcadeChampion';
import {FighterSelect, OpponentChoice} from './components/FighterSelect';
import {GauntletLadder} from './components/GauntletLadder';
import {MatchArena} from './components/MatchArena';
import {ModeSelectScreen} from './components/ModeSelectScreen';
import {SettingsTabId} from './components/SettingsModal';
import {TitleScreen} from './components/TitleScreen';
import {TournamentBracketScreen} from './components/TournamentBracketScreen';
import {
  loadTouchLayoutConfig,
  loadTouchUiPreference,
  saveTouchLayoutConfig,
  saveTouchUiPreference,
  TouchLayoutConfig,
  TouchUiPreference,
} from './components/TouchControls';
import {
  EquippedCosmeticsMap,
  loadEquippedCosmetics,
  saveEquippedCosmetics,
} from './game/cosmetics';
import {
  loadTrialProgress,
  markTrialCompleted,
  TrialProgressMap,
} from './game/trials';
import {
  applyMatchBountyProgress,
  awardFighterMasteryXp,
  claimDojoBounty,
  loadMasteryState,
  MasteryAndBountiesState,
  MatchBountyReport,
  refreshDojoBounties,
} from './game/mastery';
import {
  loadRaidClears,
  RAID_BOSS_SPECS,
  RAID_DIFFICULTY_META,
  RaidClearsMap,
  recordRaidClear,
} from './game/raid';
import type {
  CrewSubMode,
  ElementStyle,
  FighterCosmetics,
  RaidBossId,
  RaidDifficulty,
} from './game/types';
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
import {BgmTrackId} from './game/bgm';
import {
  triggerAutoFullscreenForMatch,
  useFullscreenToast,
} from './game/fullscreen';
import {getDefaultWeatherForArena} from './game/mutators';
import {
  advanceShuffledArenaAndWeather,
  getStageShuffleEnabled,
} from './game/qolSettings';
import {sound} from './game/sound';
import {useBgmSchedulerRoot, useBgmSync} from './game/useBgmSync';
import {
  KeybindConfig,
  loadComboHudMode,
  loadKeybinds,
  loadShowAiInputDisplay,
  loadShowFpsCounter,
  saveComboHudMode,
  saveKeybinds,
  saveShowAiInputDisplay,
  saveShowFpsCounter,
} from './game/keybinds';
import {
  deleteReplayFromStorage,
  loadReplays,
  SavedReplay,
  saveReplayToStorage,
} from './game/replay';
import {
  applyMatchStatDeltas,
  loadStats,
  recordArcadeClearStat,
  recordTournamentWinStat,
  resetAllStats,
} from './game/stats';
import {
  createPlayerTournamentState,
  createTournamentState,
  isHumanMatch,
  quickSimulateTournamentMatch,
  recordTournamentMatchResult,
  simulateRemainingTournament,
  simulateRivalMatchesInRound,
  TournamentDifficultyPreset,
  TournamentKind,
  TournamentLoadoutPreset,
  TournamentMatchNode,
  TournamentRoundFormat,
  TournamentState,
} from './game/tournament';
import {
  AIDifficultyLevel,
  ArcadeRunState,
  ArcadeStage,
  ArenaSelection,
  ArenaStageId,
  ComboHudMode,
  MartialPerkId,
  MatchMode,
  MatchMutatorId,
  PendingStatDeltas,
  PlayableElementStyle,
  PlayerStats,
  RoundFormat,
  StageWeatherPreset,
  WeaponEnchantment,
} from './game/types';

const ALL_ENCHANTMENTS: WeaponEnchantment[] = [
  'lifesteal',
  'overcharge',
  'iron_will',
];

function pickRandomStyle(): PlayableElementStyle {
  return PLAYABLE_STYLES[Math.floor(Math.random() * PLAYABLE_STYLES.length)];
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

function pickRandomArena(): ArenaStageId {
  const pool: ArenaStageId[] = [...BASE_ARENA_IDS, 'void_eclipse'];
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

function AppContent() {
  useBgmSchedulerRoot();
  const [titleSettingsOpen, setTitleSettingsOpen] = useState(false);
  const [screen, setScreen] = useState<
    'title' | 'modes' | 'select' | 'tournament' | 'match'
  >('title');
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
  const [matchMutator, setMatchMutator] = useState<MatchMutatorId>('standard');
  const [weatherPreset, setWeatherPreset] =
    useState<StageWeatherPreset>('sunset');
  const [roundFormat, setRoundFormat] = useState<RoundFormat>(3);
  const [aiDifficultyLevel, setAiDifficultyLevel] =
    useState<AIDifficultyLevel>('master');
  const [ai1DifficultyLevel, setAi1DifficultyLevel] =
    useState<AIDifficultyLevel>('master');
  const [ai2DifficultyLevel, setAi2DifficultyLevel] =
    useState<AIDifficultyLevel>('master');
  const [spectatorMatchKey, setSpectatorMatchKey] = useState(0);
  const [activeOpponentStyle, setActiveOpponentStyle] =
    useState<ElementStyle>('water');
  const [arcadeRun, setArcadeRun] = useState<ArcadeRunState | null>(null);
  const [stats, setStats] = useState<PlayerStats>(() => loadStats());
  const [keybinds, setKeybinds] = useState<KeybindConfig>(() => loadKeybinds());
  const [sfxVolume, setSfxVolume] = useState<number>(() => sound.getVolume());
  const [musicVolume, setMusicVolume] = useState<number>(() =>
    sound.getMusicVolume(),
  );
  const [uiVolume, setUiVolume] = useState<number>(() => sound.getUiVolume());
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [touchUiMode, setTouchUiMode] = useState<TouchUiPreference>(() =>
    loadTouchUiPreference(),
  );
  const [touchLayout, setTouchLayout] = useState<TouchLayoutConfig>(() =>
    loadTouchLayoutConfig(),
  );
  const [equippedCosmetics, setEquippedCosmetics] =
    useState<EquippedCosmeticsMap>(() => loadEquippedCosmetics());
  const [trialProgress, setTrialProgress] = useState<TrialProgressMap>(() =>
    loadTrialProgress(),
  );
  const [crewBattleActive, setCrewBattleActive] = useState(false);
  const [crewSubMode, setCrewSubMode] = useState<CrewSubMode>('versus');
  const [p1Crew, setP1Crew] = useState<PlayableElementStyle[]>([
    'fire',
    'wind',
    'water',
  ]);
  const [p2Crew, setP2Crew] = useState<PlayableElementStyle[]>([
    'earth',
    'lightning',
    'ice',
  ]);

  const [masteryState, setMasteryState] = useState<MasteryAndBountiesState>(
    () => loadMasteryState(),
  );
  const [raidClears, setRaidClears] = useState<RaidClearsMap>(() =>
    loadRaidClears(),
  );
  const [raidBossId, setRaidBossId] = useState<RaidBossId>('magma_colossus');
  const [raidDifficulty, setRaidDifficulty] =
    useState<RaidDifficulty>('normal');
  const [stageHazardsEnabled, setStageHazardsEnabled] = useState<boolean>(true);

  const handleChangeTouchLayout = useCallback((next: TouchLayoutConfig) => {
    setTouchLayout(next);
    saveTouchLayoutConfig(next);
  }, []);

  const handleChangeFighterCosmetics = useCallback(
    (style: PlayableElementStyle, next: FighterCosmetics) => {
      setEquippedCosmetics((prev) => {
        const updated: EquippedCosmeticsMap = {...prev, [style]: next};
        saveEquippedCosmetics(updated);
        return updated;
      });
    },
    [],
  );

  const handleCompleteTrial = useCallback(
    (trialId: string) => {
      setTrialProgress((prev) => {
        if (!prev[trialId]) {
          setMasteryState((ms) =>
            awardFighterMasteryXp(ms, playerStyle, 25),
          );
        }
        return markTrialCompleted(prev, trialId);
      });
    },
    [playerStyle],
  );

  const handleMatchBountyReport = useCallback(
    (report: MatchBountyReport) => {
      const bonusXp =
        matchMode === 'eclipse_raid' && report.won
          ? RAID_DIFFICULTY_META[raidDifficulty].xpReward
          : 0;
      setMasteryState((prev) => {
        const {next} = applyMatchBountyProgress(prev, {
          ...report,
          bonusXp: (report.bonusXp ?? 0) + bonusXp,
        });
        return next;
      });
    },
    [matchMode, raidDifficulty],
  );

  const handleClaimBounty = useCallback(
    (bountyId: string) => {
      setMasteryState((prev) => claimDojoBounty(prev, bountyId, playerStyle));
    },
    [playerStyle],
  );

  const handleRefreshBounties = useCallback(() => {
    setMasteryState((prev) => refreshDojoBounties(prev));
  }, []);

  const handleRaidVictory = useCallback(
    (bossId: RaidBossId, difficulty: RaidDifficulty) => {
      setRaidClears((prev) => recordRaidClear(prev, bossId, difficulty));
    },
    [],
  );
  const [comboHudMode, setComboHudMode] = useState<ComboHudMode>(() =>
    loadComboHudMode(),
  );
  const [showAiInputDisplay, setShowAiInputDisplay] = useState<boolean>(() =>
    loadShowAiInputDisplay(),
  );
  const [showFpsCounter, setShowFpsCounter] = useState<boolean>(() =>
    loadShowFpsCounter(),
  );
  const [replays, setReplays] = useState<SavedReplay[]>(() => loadReplays());
  const [activeReplay, setActiveReplay] = useState<SavedReplay | null>(null);
  const [autoOpenSettingsTab, setAutoOpenSettingsTab] =
    useState<SettingsTabId | null>(null);
  const [tournament, setTournament] = useState<TournamentState>(() =>
    createTournamentState(),
  );
  const [playerTournament, setPlayerTournament] =
    useState<TournamentState | null>(null);
  const [activeTournamentKind, setActiveTournamentKind] =
    useState<TournamentKind>('ai');
  const [tournamentSetupActive, setTournamentSetupActive] = useState(false);
  const [tournamentRoundFormat, setTournamentRoundFormat] =
    useState<TournamentRoundFormat>(3);
  const [grandFinalReplay, setGrandFinalReplay] = useState<SavedReplay | null>(
    null,
  );
  const [grandFinalReplaySaved, setGrandFinalReplaySaved] = useState(false);
  const [activeTournamentMatchId, setActiveTournamentMatchId] = useState<
    string | null
  >(null);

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

  const handleChangeShowAiInputDisplay = useCallback((enabled: boolean) => {
    saveShowAiInputDisplay(enabled);
    setShowAiInputDisplay(enabled);
  }, []);

  const handleChangeShowFpsCounter = useCallback((enabled: boolean) => {
    saveShowFpsCounter(enabled);
    setShowFpsCounter(enabled);
  }, []);

  const handleSelectModeFromTitle = useCallback((mode: MatchMode) => {
    sound.unlock();
    setTournamentSetupActive(false);
    setMatchMode(mode);
    setScreen('select');
  }, []);

  const handleRecordMatchStats = useCallback((deltas: PendingStatDeltas) => {
    setStats((prev) => applyMatchStatDeltas(prev, deltas));
  }, []);

  const handleResetStats = useCallback(() => {
    setStats(resetAllStats());
  }, []);

  const handleSaveReplay = useCallback((replay: SavedReplay) => {
    setReplays((prev) => saveReplayToStorage(prev, replay));
  }, []);

  const handleImportReplay = useCallback((replay: SavedReplay) => {
    setReplays((prev) => saveReplayToStorage(prev, replay));
  }, []);

  const handleDeleteReplay = useCallback((id: string) => {
    setReplays((prev) => deleteReplayFromStorage(prev, id));
  }, []);

  const handleWatchReplay = useCallback((replay: SavedReplay) => {
    sound.unlock();
    triggerAutoFullscreenForMatch();
    setAutoOpenSettingsTab(null);
    setActiveReplay(replay);
  }, []);

  const handleExitReplay = useCallback(() => {
    setActiveReplay(null);
    setScreen('title');
    setAutoOpenSettingsTab('replays');
  }, []);

  const handleExitToTitle = useCallback(() => {
    setActiveReplay(null);
    setArcadeRun(null);
    setCrewBattleActive(false);
    setActiveTournamentMatchId(null);
    setTournamentSetupActive(false);
    setScreen('title');
  }, []);

  const handleConsumeAutoOpenSettings = useCallback(() => {
    setAutoOpenSettingsTab(null);
  }, []);

  const handleOpenTournament = useCallback(() => {
    sound.unlock();
    setTournamentSetupActive(false);
    setActiveTournamentKind('ai');
    setActiveTournamentMatchId(null);
    setScreen('tournament');
  }, []);

  const handleOpenPlayerTournamentSetup = useCallback(() => {
    sound.unlock();
    setActiveTournamentMatchId(null);
    setMatchMode('versus');
    setTournamentSetupActive(true);
    setScreen('select');
  }, []);

  const handleSelectArena = useCallback((next: ArenaSelection) => {
    setArenaSelection(next);
    if (next !== 'random') {
      setWeatherPreset(getDefaultWeatherForArena(next));
    }
  }, []);

  const handleGeneratePlayerTournament = useCallback(() => {
    sound.unlock();
    setPlayerTournament(
      createPlayerTournamentState({
        playerStyle,
        playerEnchantment,
        playerPerks: p1Perks,
        aiDifficulty: aiDifficultyLevel,
        roundFormat: tournamentRoundFormat,
        mutator: matchMutator,
        weatherPreset,
      }),
    );
    setGrandFinalReplay(null);
    setGrandFinalReplaySaved(false);
    setActiveTournamentKind('player');
    setActiveTournamentMatchId(null);
    setTournamentSetupActive(false);
    setScreen('tournament');
  }, [
    aiDifficultyLevel,
    matchMutator,
    p1Perks,
    playerEnchantment,
    playerStyle,
    tournamentRoundFormat,
    weatherPreset,
  ]);

  const handleShufflePlayerTournament = useCallback(() => {
    sound.unlock();
    setPlayerTournament((prev) => {
      if (!prev || prev.started) return prev;
      const human = prev.matches
        .filter((m) => m.round === 'qf')
        .flatMap((m) => [m.p1, m.p2])
        .find((c): c is NonNullable<typeof c> => Boolean(c?.isHuman));
      if (!human) return prev;
      return createPlayerTournamentState({
        playerStyle: human.style,
        playerEnchantment: human.enchantment,
        playerPerks: human.perks,
        aiDifficulty: prev.playerDifficulty ?? aiDifficultyLevel,
        roundFormat: prev.roundFormat,
        mutator: prev.mutator ?? matchMutator,
        weatherPreset: prev.weatherPreset ?? weatherPreset,
      });
    });
  }, [aiDifficultyLevel, matchMutator, weatherPreset]);

  const handleShuffleTournament = useCallback(() => {
    sound.unlock();
    setTournament((prev) =>
      createTournamentState({
        difficultyPreset: prev.difficultyPreset,
        roundFormat: prev.roundFormat,
        loadoutPreset: prev.loadoutPreset,
      }),
    );
  }, []);

  const handleChangeTournamentDifficulty = useCallback(
    (preset: TournamentDifficultyPreset) => {
      setTournament((prev) =>
        prev.started
          ? prev
          : createTournamentState({
              difficultyPreset: preset,
              roundFormat: prev.roundFormat,
              loadoutPreset: prev.loadoutPreset,
            }),
      );
    },
    [],
  );

  const handleChangeTournamentRoundFormat = useCallback(
    (format: TournamentRoundFormat) => {
      setTournament((prev) =>
        prev.started
          ? prev
          : {
              ...prev,
              roundFormat: format,
            },
      );
    },
    [],
  );

  const handleChangeTournamentLoadout = useCallback(
    (preset: TournamentLoadoutPreset) => {
      setTournament((prev) =>
        prev.started
          ? prev
          : createTournamentState({
              difficultyPreset: prev.difficultyPreset,
              roundFormat: prev.roundFormat,
              loadoutPreset: preset,
              mutator: prev.mutator,
            }),
      );
    },
    [],
  );

  const handleChangeTournamentMutator = useCallback(
    (mutator: MatchMutatorId) => {
      setTournament((prev) => (prev.started ? prev : {...prev, mutator}));
    },
    [],
  );

  const handleWatchTournamentMatch = useCallback(
    (match: TournamentMatchNode) => {
      if (!match.p1 || !match.p2 || match.completed) return;
      sound.unlock();
      triggerAutoFullscreenForMatch();
      setActiveTournamentMatchId(match.id);
      setScreen('match');
    },
    [],
  );

  const handleQuickSimulateTournamentMatch = useCallback(
    (match: TournamentMatchNode) => {
      if (!match.p1 || !match.p2 || match.completed) return;
      sound.unlock();
      if (activeTournamentKind === 'player') {
        if (isHumanMatch(match)) return;
        setPlayerTournament((prev) => {
          if (!prev) return prev;
          const result = quickSimulateTournamentMatch(match, prev.roundFormat);
          return recordTournamentMatchResult(
            prev,
            match.id,
            result.winnerSide,
            result.p1Score,
            result.p2Score,
            true,
          );
        });
        return;
      }
      setTournament((prev) => {
        const result = quickSimulateTournamentMatch(match, prev.roundFormat);
        return recordTournamentMatchResult(
          prev,
          match.id,
          result.winnerSide,
          result.p1Score,
          result.p2Score,
          true,
        );
      });
    },
    [activeTournamentKind],
  );

  const handleSimulateRivalMatches = useCallback(() => {
    sound.unlock();
    setPlayerTournament((prev) =>
      prev ? simulateRivalMatchesInRound(prev) : prev,
    );
  }, []);

  const handleSimulateRestOfBracket = useCallback(() => {
    sound.unlock();
    setPlayerTournament((prev) =>
      prev ? simulateRemainingTournament(prev) : prev,
    );
  }, []);

  const handleSaveGrandFinalReplay = useCallback(() => {
    if (!grandFinalReplay || grandFinalReplaySaved) return;
    setReplays((prev) => saveReplayToStorage(prev, grandFinalReplay));
    setGrandFinalReplaySaved(true);
  }, [grandFinalReplay, grandFinalReplaySaved]);

  const handleCompleteTournamentMatch = useCallback(
    (
      winnerSide: 'p1' | 'p2',
      p1Score: number,
      p2Score: number,
      replay?: SavedReplay | null,
      alreadySaved?: boolean,
    ) => {
      if (activeTournamentMatchId) {
        if (activeTournamentKind === 'player') {
          const currentTourney = playerTournament;
          const tMatch = currentTourney?.matches.find(
            (m) => m.id === activeTournamentMatchId,
          );
          if (currentTourney && tMatch && !tMatch.completed && tMatch.p1 && tMatch.p2) {
            const humanOnRight = Boolean(tMatch.p2.isHuman);
            const mappedWinner: 'p1' | 'p2' = humanOnRight
              ? winnerSide === 'p1'
                ? 'p2'
                : 'p1'
              : winnerSide;
            const mappedP1Score = humanOnRight ? p2Score : p1Score;
            const mappedP2Score = humanOnRight ? p1Score : p2Score;

            if (
              tMatch.id === 'final-0' &&
              isHumanMatch(tMatch) &&
              winnerSide === 'p1'
            ) {
              const human = tMatch.p1.isHuman ? tMatch.p1 : tMatch.p2;
              setStats((prev) =>
                recordTournamentWinStat(
                  prev,
                  human.style,
                  currentTourney.playerDifficulty ?? 'master',
                ),
              );
              setGrandFinalReplay(replay ?? null);
              setGrandFinalReplaySaved(Boolean(alreadySaved));
            }

            setPlayerTournament((prev) =>
              prev
                ? recordTournamentMatchResult(
                    prev,
                    activeTournamentMatchId,
                    mappedWinner,
                    mappedP1Score,
                    mappedP2Score,
                    false,
                  )
                : prev,
            );
          }
        } else {
          setTournament((prev) =>
            recordTournamentMatchResult(
              prev,
              activeTournamentMatchId,
              winnerSide,
              p1Score,
              p2Score,
              false,
            ),
          );
        }
      }
      setActiveTournamentMatchId(null);
      setScreen('tournament');
    },
    [activeTournamentKind, activeTournamentMatchId, playerTournament],
  );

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
    setUiVolume(sound.getUiVolume());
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

  const handleChangeUiVolume = useCallback((nextVolume: number) => {
    sound.unlock();
    sound.setUiVolume(nextVolume);
    setUiVolume(sound.getUiVolume());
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
    triggerAutoFullscreenForMatch();

    if (matchMode === 'arcade') {
      setArcadeRun(
        createNewArcadeRun(
          playerStyle,
          playerEnchantment,
          p1Perks,
          aiDifficultyLevel,
        ),
      );
      setScreen('match');
      return;
    }
    if (matchMode === 'eclipse_raid') {
      const bossSpec = RAID_BOSS_SPECS[raidBossId];
      setActiveArena(bossSpec.arena);
      setActiveOpponentStyle(bossSpec.baseStyle);
      setAiEnchantment(pickRandomEnchantment());
      setAiPerks(pickRandomPerks());
      setScreen('match');
      return;
    }

    const resolvedArena =
      arenaSelection === 'random' ? pickRandomArena() : arenaSelection;
    setActiveArena(resolvedArena);

    if (matchMode === 'training') {
      setScreen('match');
      return;
    }
    if (matchMode === 'local_pvp' || matchMode === 'ai_vs_ai') {
      setScreen('match');
      return;
    }
    if (matchMode === 'survival') {
      const others = PLAYABLE_STYLES.filter((s) => s !== playerStyle);
      const firstOpponent =
        others[Math.floor(Math.random() * others.length)] ?? pickRandomStyle();
      setActiveOpponentStyle(firstOpponent);
      setAiEnchantment(pickRandomEnchantment());
      setAiPerks(pickRandomPerks());
      setScreen('match');
      return;
    }
    const resolved =
      opponentChoice === 'random' ? pickRandomStyle() : opponentChoice;
    setActiveOpponentStyle(resolved);
    setScreen('match');
  };

  const handleRandomizeSpectatorRematch = useCallback(() => {
    sound.unlock();
    const nextP1 = pickRandomStyle();
    const pool = PLAYABLE_STYLES.filter((s) => s !== nextP1);
    const nextP2 =
      pool.length > 0
        ? pool[Math.floor(Math.random() * pool.length)]
        : pickRandomStyle();
    setPlayerStyle(nextP1);
    setP2Style(nextP2);
    setPlayerEnchantment(pickRandomEnchantment());
    setP2Enchantment(pickRandomEnchantment());
    setP1Perks(pickRandomPerks());
    setP2Perks(pickRandomPerks());
    if (arenaSelection === 'random') {
      setActiveArena(pickRandomArena());
    }
    setSpectatorMatchKey((k) => k + 1);
  }, [arenaSelection]);

  const handleStageShuffled = useCallback(
    (nextArena: ArenaStageId, nextWeather: StageWeatherPreset) => {
      if (arenaSelection !== 'random') {
        setArenaSelection(nextArena);
      }
      setActiveArena(nextArena);
      setWeatherPreset(nextWeather);
    },
    [arenaSelection],
  );

  const handleExitToSelect = useCallback(() => {
    if (matchMode === 'versus' || matchMode === 'survival') {
      setAiEnchantment(pickRandomEnchantment());
      setAiPerks(pickRandomPerks());
    }
    if (
      getStageShuffleEnabled() &&
      (matchMode === 'versus' ||
        matchMode === 'local_pvp' ||
        matchMode === 'survival')
    ) {
      const nextStage = advanceShuffledArenaAndWeather(
        activeArena,
        weatherPreset,
      );
      if (arenaSelection !== 'random') {
        setArenaSelection(nextStage.arena);
      }
      setActiveArena(nextStage.arena);
      setWeatherPreset(nextStage.weatherPreset);
    }
    setArcadeRun(null);
    setScreen('select');
  }, [activeArena, arenaSelection, matchMode, weatherPreset]);

  const handleArcadeStartNextMatch = useCallback(() => {
    sound.unlock();
    triggerAutoFullscreenForMatch();
    setArcadeRun((prev) => (prev ? {...prev, screen: 'match'} : null));
  }, []);

  const handleArcadeStageWin = useCallback(() => {
    const isFinalClear =
      arcadeRun !== null &&
      arcadeRun.screen !== 'champion' &&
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

  const activeTourneyForBgm =
    activeTournamentKind === 'player' ? playerTournament : tournament;
  const activeTourneyMatchForBgm = activeTournamentMatchId
    ? activeTourneyForBgm?.matches.find((m) => m.id === activeTournamentMatchId)
    : undefined;
  const tournamentMatchArenaActive = Boolean(
    screen === 'match' &&
      activeTourneyForBgm &&
      activeTourneyMatchForBgm &&
      activeTourneyMatchForBgm.p1 &&
      activeTourneyMatchForBgm.p2,
  );
  const arcadeMatchArenaActive = Boolean(
    screen === 'match' &&
      matchMode === 'arcade' &&
      arcadeRun &&
      arcadeRun.screen !== 'champion' &&
      arcadeRun.screen !== 'ladder',
  );
  const standardMatchArenaActive = Boolean(
    screen === 'match' &&
      !activeTournamentMatchId &&
      !(matchMode === 'arcade' && arcadeRun),
  );
  const matchArenaActive = Boolean(
    activeReplay ||
      tournamentMatchArenaActive ||
      arcadeMatchArenaActive ||
      standardMatchArenaActive,
  );

  let appBgmTrack: BgmTrackId = 'title';
  if (
    screen === 'match' &&
    matchMode === 'arcade' &&
    arcadeRun?.screen === 'champion'
  ) {
    appBgmTrack = 'victory';
  } else if (
    screen === 'match' &&
    matchMode === 'arcade' &&
    arcadeRun?.screen === 'ladder'
  ) {
    appBgmTrack = 'prep';
  } else if (screen === 'select' || screen === 'tournament') {
    appBgmTrack = 'prep';
  } else if (screen === 'title' && titleSettingsOpen) {
    appBgmTrack = 'prep';
  }

  useBgmSync({
    enabled: !matchArenaActive,
    track: appBgmTrack,
  });

  // Replay Theater (never writes to Battle Records)
  if (activeReplay) {
    return (
      <MatchArena
        key={`replay-${activeReplay.id}`}
        mode={activeReplay.mode}
        arena={activeReplay.arena}
        p1Style={activeReplay.p1Style}
        p2Style={activeReplay.p2Style}
        p1Enchantment={activeReplay.p1Enchantment}
        p2Enchantment={activeReplay.p2Enchantment}
        p1Perks={activeReplay.p1Perks}
        p2Perks={activeReplay.p2Perks}
        arcadeStage={activeReplay.arcadeStage}
        isBoss={activeReplay.isBoss}
        aiDifficulty={activeReplay.aiDifficulty}
        aiDifficultyLevel={activeReplay.aiDifficultyLevel}
        ai1DifficultyLevel={activeReplay.ai1DifficultyLevel}
        ai2DifficultyLevel={activeReplay.ai2DifficultyLevel}
        roundsToWin={activeReplay.roundsToWin}
        mutator={activeReplay.mutator}
        weatherPreset={activeReplay.weatherPreset}
        replayData={activeReplay}
        onExitReplay={handleExitReplay}
        onRecordStats={undefined}
        sfxVolume={sfxVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        musicVolume={musicVolume}
        onChangeMusicVolume={handleChangeMusicVolume}
        uiVolume={uiVolume}
        onChangeUiVolume={handleChangeUiVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode="off"
        onChangeTouchUiMode={handleChangeTouchUiMode}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
        showAiInputDisplay={showAiInputDisplay}
        onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
        showFpsCounter={showFpsCounter}
        onChangeShowFpsCounter={handleChangeShowFpsCounter}
        highestComboRecord={0}
        stats={stats}
        onResetStats={handleResetStats}
        replays={replays}
        onWatchReplay={handleWatchReplay}
        onDeleteReplay={handleDeleteReplay}
        onImportReplay={handleImportReplay}
        masteryState={masteryState}
        onClaimBounty={handleClaimBounty}
        onRefreshBounties={handleRefreshBounties}
        stageHazardsEnabled={activeReplay.stageHazardsEnabled}
        raidBossId={activeReplay.raidBossId}
        raidDifficulty={activeReplay.raidDifficulty}
        keybinds={keybinds}
        onUpdateKeybinds={handleUpdateKeybinds}
        onExitToSelect={handleExitReplay}
      />
    );
  }

  // Live Tournament Match (Player vs. AI records personal stats; AI vs. AI never writes to Battle Records)
  if (screen === 'match' && activeTournamentMatchId) {
    const activeTourney =
      activeTournamentKind === 'player' ? playerTournament : tournament;
    const tMatch = activeTourney?.matches.find(
      (m) => m.id === activeTournamentMatchId,
    );
    if (activeTourney && tMatch && tMatch.p1 && tMatch.p2) {
      const playableHuman =
        activeTournamentKind === 'player' && isHumanMatch(tMatch);
      if (playableHuman) {
        const human = tMatch.p1.isHuman ? tMatch.p1 : tMatch.p2;
        const cpu = tMatch.p1.isHuman ? tMatch.p2 : tMatch.p1;
        return (
          <MatchArena
            key={`ptourney-${activeTourney.id}-${tMatch.id}`}
            mode="versus"
            arena={tMatch.arena}
            p1Style={human.style}
            p2Style={cpu.style}
            p1Enchantment={human.enchantment}
            p2Enchantment={cpu.enchantment}
            p1Perks={human.perks}
            p2Perks={cpu.perks}
            aiDifficultyLevel={cpu.difficulty}
            roundsToWin={activeTourney.roundFormat === 1 ? 1 : 2}
            tournamentMatchLabel={tMatch.label}
            onTournamentMatchComplete={handleCompleteTournamentMatch}
            onSaveReplay={handleSaveReplay}
            onRecordStats={handleRecordMatchStats}
            sfxVolume={sfxVolume}
            onChangeSfxVolume={handleChangeSfxVolume}
            musicVolume={musicVolume}
            onChangeMusicVolume={handleChangeMusicVolume}
            uiVolume={uiVolume}
            onChangeUiVolume={handleChangeUiVolume}
            muted={muted}
            onToggleMute={toggleMute}
            touchUiMode={touchUiMode}
            onChangeTouchUiMode={handleChangeTouchUiMode}
            touchLayout={touchLayout}
            onChangeTouchLayout={handleChangeTouchLayout}
            comboHudMode={comboHudMode}
            onChangeComboHudMode={handleChangeComboHudMode}
            showAiInputDisplay={showAiInputDisplay}
            onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
            showFpsCounter={showFpsCounter}
            onChangeShowFpsCounter={handleChangeShowFpsCounter}
            highestComboRecord={stats.highestCombo}
            stats={stats}
            onResetStats={handleResetStats}
            replays={replays}
            onWatchReplay={handleWatchReplay}
            onDeleteReplay={handleDeleteReplay}
            onImportReplay={handleImportReplay}
            stageHazardsEnabled={false}
            p1CosmeticsMap={equippedCosmetics}
            p1MasteryXp={masteryState.xpByFighter[human.style] ?? 0}
            masteryState={masteryState}
            onClaimBounty={handleClaimBounty}
            onRefreshBounties={handleRefreshBounties}
            onMatchBountyReport={handleMatchBountyReport}
            keybinds={keybinds}
            onUpdateKeybinds={handleUpdateKeybinds}
            onExitToSelect={() => {
              setActiveTournamentMatchId(null);
              setScreen('tournament');
            }}
            onExitToTitle={handleExitToTitle}
          />
        );
      }

      return (
        <MatchArena
          key={`tourney-${activeTourney.id}-${tMatch.id}`}
          mode="ai_vs_ai"
          arena={tMatch.arena}
          p1Style={tMatch.p1.style}
          p2Style={tMatch.p2.style}
          p1Enchantment={tMatch.p1.enchantment}
          p2Enchantment={tMatch.p2.enchantment}
          p1Perks={tMatch.p1.perks}
          p2Perks={tMatch.p2.perks}
          ai1DifficultyLevel={tMatch.p1.difficulty}
          ai2DifficultyLevel={tMatch.p2.difficulty}
          roundsToWin={activeTourney.roundFormat === 1 ? 1 : 2}
          tournamentMatchLabel={tMatch.label}
          onTournamentMatchComplete={handleCompleteTournamentMatch}
          onSaveReplay={handleSaveReplay}
          onRecordStats={undefined}
          sfxVolume={sfxVolume}
          onChangeSfxVolume={handleChangeSfxVolume}
          musicVolume={musicVolume}
          onChangeMusicVolume={handleChangeMusicVolume}
          uiVolume={uiVolume}
          onChangeUiVolume={handleChangeUiVolume}
          muted={muted}
          onToggleMute={toggleMute}
          touchUiMode="off"
          onChangeTouchUiMode={handleChangeTouchUiMode}
          comboHudMode={comboHudMode}
          onChangeComboHudMode={handleChangeComboHudMode}
          showAiInputDisplay={showAiInputDisplay}
          onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
          showFpsCounter={showFpsCounter}
          onChangeShowFpsCounter={handleChangeShowFpsCounter}
          highestComboRecord={stats.highestCombo}
          stats={stats}
          onResetStats={handleResetStats}
          replays={replays}
          onWatchReplay={handleWatchReplay}
          onDeleteReplay={handleDeleteReplay}
          onImportReplay={handleImportReplay}
          stageHazardsEnabled={false}
          masteryState={masteryState}
          onClaimBounty={handleClaimBounty}
          onRefreshBounties={handleRefreshBounties}
          keybinds={keybinds}
          onUpdateKeybinds={handleUpdateKeybinds}
          onExitToSelect={() => {
            setActiveTournamentMatchId(null);
            setScreen('tournament');
          }}
          onExitToTitle={handleExitToTitle}
        />
      );
    }
  }

  if (screen === 'tournament') {
    const isPlayerTourney =
      activeTournamentKind === 'player' && playerTournament !== null;
    const shownTournament = isPlayerTourney ? playerTournament : tournament;
    return (
      <TournamentBracketScreen
        tournament={shownTournament}
        arenaSelection={arenaSelection}
        onBack={() => setScreen('modes')}
        onExitToMenu={() => setScreen('modes')}
        onShuffle={
          isPlayerTourney
            ? handleShufflePlayerTournament
            : handleShuffleTournament
        }
        onNewTournament={
          isPlayerTourney
            ? handleOpenPlayerTournamentSetup
            : handleShuffleTournament
        }
        onChangeDifficultyPreset={handleChangeTournamentDifficulty}
        onChangeRoundFormat={handleChangeTournamentRoundFormat}
        onChangeLoadoutPreset={handleChangeTournamentLoadout}
        onChangeMutator={!isPlayerTourney ? handleChangeTournamentMutator : undefined}
        onPlayMatch={isPlayerTourney ? handleWatchTournamentMatch : undefined}
        onWatchMatch={handleWatchTournamentMatch}
        onQuickSimulate={handleQuickSimulateTournamentMatch}
        onSimulateRoundRivals={
          isPlayerTourney ? handleSimulateRivalMatches : undefined
        }
        onSimulateRestOfBracket={
          isPlayerTourney ? handleSimulateRestOfBracket : undefined
        }
        grandFinalReplay={isPlayerTourney ? grandFinalReplay : null}
        grandFinalReplaySaved={isPlayerTourney ? grandFinalReplaySaved : false}
        onSaveGrandFinalReplay={
          isPlayerTourney ? handleSaveGrandFinalReplay : undefined
        }
      />
    );
  }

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
        onSaveReplay={handleSaveReplay}
        replays={replays}
        onWatchReplay={handleWatchReplay}
        onDeleteReplay={handleDeleteReplay}
        onImportReplay={handleImportReplay}
        stageHazardsEnabled={stageHazardsEnabled}
        weatherPreset={activeStage.isBoss ? 'eclipse' : 'sunset'}
        p1MasteryXp={masteryState.xpByFighter[arcadeRun.playerStyle] ?? 0}
        masteryState={masteryState}
        onClaimBounty={handleClaimBounty}
        onRefreshBounties={handleRefreshBounties}
        onMatchBountyReport={handleMatchBountyReport}
        sfxVolume={sfxVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        musicVolume={musicVolume}
        onChangeMusicVolume={handleChangeMusicVolume}
        uiVolume={uiVolume}
        onChangeUiVolume={handleChangeUiVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode={touchUiMode}
        onChangeTouchUiMode={handleChangeTouchUiMode}
        touchLayout={touchLayout}
        onChangeTouchLayout={handleChangeTouchLayout}
        p1CosmeticsMap={equippedCosmetics}
        trialProgress={trialProgress}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
        showAiInputDisplay={showAiInputDisplay}
        onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
        showFpsCounter={showFpsCounter}
        onChangeShowFpsCounter={handleChangeShowFpsCounter}
        highestComboRecord={stats.highestCombo}
        stats={stats}
        onResetStats={handleResetStats}
        keybinds={keybinds}
        onUpdateKeybinds={handleUpdateKeybinds}
        onExitToSelect={handleExitToSelect}
        onExitToTitle={handleExitToTitle}
      />
    );
  }

  if (screen === 'match') {
    const isDualSide = matchMode === 'local_pvp' || matchMode === 'ai_vs_ai';
    const p2MatchStyle =
      matchMode === 'training'
        ? dummyStyle
        : isDualSide
          ? p2Style
          : activeOpponentStyle;
    const p2MatchEnchantment =
      matchMode === 'training'
        ? dummyEnchantment
        : isDualSide
          ? p2Enchantment
          : aiEnchantment;
    const p2MatchPerks =
      matchMode === 'training'
        ? dummyPerks
        : isDualSide
          ? p2Perks
          : aiPerks;
    const resolvedRoundsToWin =
      matchMode === 'survival' || matchMode === 'eclipse_raid'
        ? 1
        : (ROUND_FORMAT_OPTIONS.find((opt) => opt.id === roundFormat)
            ?.roundsToWin ?? 2);

    return (
      <MatchArena
        key={matchMode === 'ai_vs_ai' ? `spectator-${spectatorMatchKey}` : matchMode}
        mode={matchMode}
        arena={activeArena}
        p1Style={playerStyle}
        p2Style={p2MatchStyle}
        p1Enchantment={playerEnchantment}
        p2Enchantment={p2MatchEnchantment}
        p1Perks={p1Perks}
        p2Perks={p2MatchPerks}
        aiDifficultyLevel={aiDifficultyLevel}
        ai1DifficultyLevel={ai1DifficultyLevel}
        ai2DifficultyLevel={ai2DifficultyLevel}
        roundsToWin={resolvedRoundsToWin}
        stageHazardsEnabled={stageHazardsEnabled}
        mutator={
          matchMode === 'versus' || matchMode === 'local_pvp'
            ? matchMutator
            : 'standard'
        }
        weatherPreset={
          matchMode === 'eclipse_raid'
            ? getDefaultWeatherForArena(activeArena)
            : weatherPreset
        }
        raidBossId={matchMode === 'eclipse_raid' ? raidBossId : undefined}
        raidDifficulty={
          matchMode === 'eclipse_raid' ? raidDifficulty : undefined
        }
        p1MasteryXp={masteryState.xpByFighter[playerStyle] ?? 0}
        masteryState={masteryState}
        onClaimBounty={handleClaimBounty}
        onRefreshBounties={handleRefreshBounties}
        onMatchBountyReport={handleMatchBountyReport}
        onRaidVictory={handleRaidVictory}
        onRandomizeSpectatorRematch={
          matchMode === 'ai_vs_ai' ? handleRandomizeSpectatorRematch : undefined
        }
        onRecordStats={
          matchMode === 'versus' ||
          matchMode === 'survival' ||
          matchMode === 'eclipse_raid'
            ? handleRecordMatchStats
            : undefined
        }
        onSaveReplay={matchMode !== 'training' ? handleSaveReplay : undefined}
        replays={replays}
        onWatchReplay={handleWatchReplay}
        onDeleteReplay={handleDeleteReplay}
        onImportReplay={handleImportReplay}
        sfxVolume={sfxVolume}
        onChangeSfxVolume={handleChangeSfxVolume}
        musicVolume={musicVolume}
        onChangeMusicVolume={handleChangeMusicVolume}
        uiVolume={uiVolume}
        onChangeUiVolume={handleChangeUiVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode={touchUiMode}
        onChangeTouchUiMode={handleChangeTouchUiMode}
        touchLayout={touchLayout}
        onChangeTouchLayout={handleChangeTouchLayout}
        p1Crew={crewBattleActive ? p1Crew : undefined}
        p2Crew={crewBattleActive ? p2Crew : undefined}
        crewSubMode={crewBattleActive ? crewSubMode : undefined}
        p1CosmeticsMap={equippedCosmetics}
        p2CosmeticsMap={
          matchMode === 'local_pvp' || matchMode === 'training'
            ? equippedCosmetics
            : undefined
        }
        trialProgress={trialProgress}
        onCompleteTrial={handleCompleteTrial}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
        showAiInputDisplay={showAiInputDisplay}
        onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
        showFpsCounter={showFpsCounter}
        onChangeShowFpsCounter={handleChangeShowFpsCounter}
        highestComboRecord={stats.highestCombo}
        stats={stats}
        onResetStats={handleResetStats}
        keybinds={keybinds}
        onUpdateKeybinds={handleUpdateKeybinds}
        onStageShuffled={handleStageShuffled}
        onExitToSelect={handleExitToSelect}
        onExitToTitle={handleExitToTitle}
      />
    );
  }

  if (screen === 'title') {
    return (
      <TitleScreen
        onPlay={() => {
          sound.unlock();
          setScreen('modes');
        }}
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
        uiVolume={uiVolume}
        onChangeUiVolume={handleChangeUiVolume}
        muted={muted}
        onToggleMute={toggleMute}
        touchUiMode={touchUiMode}
        onChangeTouchUiMode={handleChangeTouchUiMode}
        touchLayout={touchLayout}
        onChangeTouchLayout={handleChangeTouchLayout}
        comboHudMode={comboHudMode}
        onChangeComboHudMode={handleChangeComboHudMode}
        showAiInputDisplay={showAiInputDisplay}
        onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
        showFpsCounter={showFpsCounter}
        onChangeShowFpsCounter={handleChangeShowFpsCounter}
        replays={replays}
        onWatchReplay={handleWatchReplay}
        onDeleteReplay={handleDeleteReplay}
        onImportReplay={handleImportReplay}
        masteryState={masteryState}
        onClaimBounty={handleClaimBounty}
        onRefreshBounties={handleRefreshBounties}
        autoOpenSettingsTab={autoOpenSettingsTab}
        onConsumeAutoOpenSettings={handleConsumeAutoOpenSettings}
        onSettingsOpenChange={setTitleSettingsOpen}
      />
    );
  }

  if (screen === 'modes') {
    return (
      <ModeSelectScreen
        onSelectMode={(m) => {
          setCrewBattleActive(false);
          handleSelectModeFromTitle(m);
        }}
        onOpenCrewBattle={() => {
          setTournamentSetupActive(false);
          setCrewBattleActive(true);
          setMatchMode(crewSubMode);
          setScreen('select');
        }}
        onOpenPlayerTournament={() => {
          setCrewBattleActive(false);
          handleOpenPlayerTournamentSetup();
        }}
        onOpenTournament={() => {
          setCrewBattleActive(false);
          handleOpenTournament();
        }}
        onBack={() => setScreen('title')}
        arenaSelection={arenaSelection}
      />
    );
  }

  return (
    <FighterSelect
      mode={matchMode}
      onBackToTitle={() => {
        setTournamentSetupActive(false);
        setCrewBattleActive(false);
        setScreen('modes');
      }}
      selectedStyle={playerStyle}
      onSelectStyle={setPlayerStyle}
      selectedEnchantment={playerEnchantment}
      onSelectEnchantment={setPlayerEnchantment}
      p1Perks={p1Perks}
      onChangeP1Perks={setP1Perks}
      opponentChoice={opponentChoice}
      onSelectOpponent={handleSelectOpponent}
      aiEnchantment={aiEnchantment}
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
      onSelectArena={handleSelectArena}
      matchMutator={matchMutator}
      onSelectMatchMutator={setMatchMutator}
      weatherPreset={weatherPreset}
      onSelectWeatherPreset={setWeatherPreset}
      roundFormat={roundFormat}
      onSelectRoundFormat={setRoundFormat}
      aiDifficultyLevel={aiDifficultyLevel}
      onSelectAiDifficultyLevel={setAiDifficultyLevel}
      ai1DifficultyLevel={ai1DifficultyLevel}
      onSelectAi1DifficultyLevel={setAi1DifficultyLevel}
      ai2DifficultyLevel={ai2DifficultyLevel}
      onSelectAi2DifficultyLevel={setAi2DifficultyLevel}
      stats={stats}
      onResetStats={handleResetStats}
      keybinds={keybinds}
      onUpdateKeybinds={handleUpdateKeybinds}
      sfxVolume={sfxVolume}
      onChangeSfxVolume={handleChangeSfxVolume}
      musicVolume={musicVolume}
      onChangeMusicVolume={handleChangeMusicVolume}
      uiVolume={uiVolume}
      onChangeUiVolume={handleChangeUiVolume}
      muted={muted}
      onToggleMute={toggleMute}
      touchUiMode={touchUiMode}
      onChangeTouchUiMode={handleChangeTouchUiMode}
      touchLayout={touchLayout}
      onChangeTouchLayout={handleChangeTouchLayout}
      equippedCosmetics={equippedCosmetics}
      onChangeFighterCosmetics={handleChangeFighterCosmetics}
      trialProgress={trialProgress}
      crewMode={crewBattleActive}
      crewSubMode={crewSubMode}
      onChangeCrewSubMode={(sub) => {
        setCrewSubMode(sub);
        setMatchMode(sub);
      }}
      p1Crew={p1Crew}
      onChangeP1Crew={setP1Crew}
      p2Crew={p2Crew}
      onChangeP2Crew={setP2Crew}
      comboHudMode={comboHudMode}
      onChangeComboHudMode={handleChangeComboHudMode}
      showAiInputDisplay={showAiInputDisplay}
      onChangeShowAiInputDisplay={handleChangeShowAiInputDisplay}
      showFpsCounter={showFpsCounter}
      onChangeShowFpsCounter={handleChangeShowFpsCounter}
      replays={replays}
      onWatchReplay={handleWatchReplay}
      onDeleteReplay={handleDeleteReplay}
      onImportReplay={handleImportReplay}
      stageHazardsEnabled={stageHazardsEnabled}
      onChangeStageHazardsEnabled={setStageHazardsEnabled}
      raidBossId={raidBossId}
      onChangeRaidBossId={setRaidBossId}
      raidDifficulty={raidDifficulty}
      onChangeRaidDifficulty={setRaidDifficulty}
      raidClears={raidClears}
      masteryState={masteryState}
      onClaimBounty={handleClaimBounty}
      onRefreshBounties={handleRefreshBounties}
      onStartMatch={
        tournamentSetupActive
          ? handleGeneratePlayerTournament
          : handleStartMatch
      }
      tournamentSetup={tournamentSetupActive}
      tournamentRoundFormat={tournamentRoundFormat}
      onSelectTournamentRoundFormat={setTournamentRoundFormat}
    />
  );
}

export default function App() {
  const fullscreenToast = useFullscreenToast();
  return (
    <>
      <AppContent />
      {fullscreenToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-1.5 rounded-xl border border-amber-300/60 bg-[#140d11]/96 text-amber-100 text-xs font-bold uppercase tracking-wider shadow-[0_10px_28px_rgba(0,0,0,0.75)] whitespace-nowrap"
        >
          {fullscreenToast}
        </div>
      )}
    </>
  );
}
