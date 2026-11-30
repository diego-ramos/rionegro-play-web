import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Crosshair,
  Download,
  FileCheck2,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { computeImerCategoryFromBirthDate, PLAYER_POSITIONS } from '../config/env';
import { useTournament } from '../context/TournamentContext';
import { apiClient } from '../services/apiClient';
import {
  BackendActaSummary,
  BackendMatch,
  BackendPlayer,
  BackendTeam,
  BackendVenue,
  UpdatePlayerPayload,
} from '../types/rionegroPlay';
import { compressPortraitPhoto } from '../utils/imageCompress';
import {
  areSameCoordinates,
  buildGoogleMapsUrl,
  formatCoord,
  isGenericMunicipalAddress,
  normalizeVenueText,
  parseMapInput,
} from '../utils/mapLinks';
import { CameraCaptureModal, CameraCaptureResult } from './CameraCaptureModal';
import { VenueMapPickerModal, VenueMapSelection } from './VenueMapPickerModal';

type AdminSubTab = 'canchas' | 'equipos' | 'deportistas' | 'partidos' | 'actas' | 'cierre';

const PLAYERS_PAGE_SIZE = 25;

function normalizeAdminSearch(val: string): string {
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const AdminPanelModule: React.FC = () => {
  const {
    authSession,
    openLoginModal,
    venues,
    teams,
    players,
    matches,
    selectedCategoria,
    setSelectedCategoria,
    availableCategories,
    refreshPilotData,
    setActiveTab,
  } = useTournament();

  const [subTab, setSubTab] = useState<AdminSubTab>('canchas');
  const [actas, setActas] = useState<BackendActaSummary[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Venue form
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [venueLat, setVenueLat] = useState('');
  const [venueLng, setVenueLng] = useState('');
  const [venueMapLinkInput, setVenueMapLinkInput] = useState('');
  const [editingVenueId, setEditingVenueId] = useState<string | null>(null);
  const [confirmDeleteVenueId, setConfirmDeleteVenueId] = useState<string | null>(null);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [locatingVenueGps, setLocatingVenueGps] = useState(false);

  // Team form & filter
  const [teamName, setTeamName] = useState('');
  const [teamBarrio, setTeamBarrio] = useState('');
  const [teamCategoria, setTeamCategoria] = useState(selectedCategoria);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);
  const [teamSearchQuery, setTeamSearchQuery] = useState('');
  const [teamCategoryFilter, setTeamCategoryFilter] = useState<string>('ALL');

  // Players filters & pagination
  const [selectedTeamFilterId, setSelectedTeamFilterId] = useState<string>('ALL');
  const [playerCategoryFilter, setPlayerCategoryFilter] = useState<string>('ALL');
  const [playerStatusFilter, setPlayerStatusFilter] = useState<string>('ALL');
  const [playerSexFilter, setPlayerSexFilter] = useState<string>('ALL');
  const [playerSearchQuery, setPlayerSearchQuery] = useState('');
  const [playerPage, setPlayerPage] = useState(1);

  // Player edit modal & delete confirmation
  const [confirmDeletePlayerId, setConfirmDeletePlayerId] = useState<string | null>(null);
  const [editingPlayer, setEditingPlayer] = useState<BackendPlayer | null>(null);
  const [editPlayerNombres, setEditPlayerNombres] = useState('');
  const [editPlayerApellidos, setEditPlayerApellidos] = useState('');
  const [editPlayerTipoDoc, setEditPlayerTipoDoc] = useState('TI');
  const [editPlayerNumDoc, setEditPlayerNumDoc] = useState('');
  const [editPlayerFechaNac, setEditPlayerFechaNac] = useState('');
  const [editPlayerSexo, setEditPlayerSexo] = useState<'' | 'M' | 'F' | 'NB'>('');
  const [editPlayerCategoria, setEditPlayerCategoria] = useState('');
  const [editPlayerClubId, setEditPlayerClubId] = useState('');
  const [editPlayerDorsal, setEditPlayerDorsal] = useState('');
  const [editPlayerPosicion, setEditPlayerPosicion] = useState('');
  const [editPlayerEpsEntidad, setEditPlayerEpsEntidad] = useState('');
  const [editPlayerEpsEstado, setEditPlayerEpsEstado] = useState('ACTIVO');
  const [editPlayerAcudienteTipoDoc, setEditPlayerAcudienteTipoDoc] = useState('CC');
  const [editPlayerAcudienteNumDoc, setEditPlayerAcudienteNumDoc] = useState('');
  const [editPlayerAcudienteNombre, setEditPlayerAcudienteNombre] = useState('');
  const [editPlayerAcudienteTelefono, setEditPlayerAcudienteTelefono] = useState('');
  const [editPlayerEstado, setEditPlayerEstado] = useState<'HABILITADO' | 'SANCIONADO' | 'INHABILITADO'>('HABILITADO');
  const [editPlayerMotivo, setEditPlayerMotivo] = useState('');
  const [editPlayerFotoDataUrl, setEditPlayerFotoDataUrl] = useState('');
  const [editPlayerFotoChanged, setEditPlayerFotoChanged] = useState(false);
  const [editPlayerError, setEditPlayerError] = useState<string | null>(null);
  const [editPhotoCameraOpen, setEditPhotoCameraOpen] = useState(false);
  const editPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Match form
  const [matchCategoria, setMatchCategoria] = useState(selectedCategoria);
  const [matchLocalId, setMatchLocalId] = useState('');
  const [matchVisitorId, setMatchVisitorId] = useState('');
  const [matchVenueId, setMatchVenueId] = useState('');
  const [matchFecha, setMatchFecha] = useState('Jornada Piloto 1');
  const [matchScheduled, setMatchScheduled] = useState('2026-11-28T14:00');
  const [matchReferee, setMatchReferee] = useState('Carlos Mario Gómez');
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [confirmDeleteMatchId, setConfirmDeleteMatchId] = useState<string | null>(null);
  const [matchListSearch, setMatchListSearch] = useState('');

  // Purge confirmation
  const [purgeConfirmText, setPurgeConfirmText] = useState('');

  const isAdmin = authSession?.role === 'ADMIN_IMER';
  const teamsInMatchCategory = useMemo(
    () =>
      teams.filter((t) => t.categoriaId.toLowerCase() === matchCategoria.toLowerCase()),
    [teams, matchCategoria]
  );

  const teamById = useMemo(
    () => new Map<string, BackendTeam>(teams.map((t) => [t.id, t])),
    [teams]
  );

  const playerCountByTeamId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of players) {
      counts.set(p.clubId, (counts.get(p.clubId) || 0) + 1);
    }
    return counts;
  }, [players]);

  const unassignedPlayersCount = useMemo(
    () => players.filter((p) => !teamById.has(p.clubId)).length,
    [players, teamById]
  );

  const filteredTeams = useMemo(() => {
    const q = normalizeAdminSearch(teamSearchQuery);
    return teams
      .filter((t) => {
        if (
          teamCategoryFilter !== 'ALL' &&
          t.categoriaId.toLowerCase() !== teamCategoryFilter.toLowerCase()
        ) {
          return false;
        }
        if (!q) return true;
        return normalizeAdminSearch(`${t.nombre} ${t.barrio} ${t.categoriaId}`).includes(q);
      })
      .sort((a, b) => {
        const catDiff = a.categoriaId.localeCompare(b.categoriaId, 'es');
        return catDiff !== 0 ? catDiff : a.nombre.localeCompare(b.nombre, 'es');
      });
  }, [teams, teamCategoryFilter, teamSearchQuery]);

  const teamsForPlayerFilter = useMemo(() => {
    if (playerCategoryFilter === 'ALL') return teams;
    return teams.filter(
      (t) => t.categoriaId.toLowerCase() === playerCategoryFilter.toLowerCase()
    );
  }, [teams, playerCategoryFilter]);

  const sexSummary = useMemo(() => {
    let f = 0;
    let m = 0;
    let nb = 0;
    let unset = 0;
    for (const p of players) {
      const s = (p.sexo || '').toUpperCase();
      if (s === 'F') f++;
      else if (s === 'M') m++;
      else if (s === 'NB') nb++;
      else unset++;
    }
    return { f, m, nb, unset };
  }, [players]);

  const filteredPlayers = useMemo(() => {
    const q = normalizeAdminSearch(playerSearchQuery);
    return players.filter((p) => {
      if (
        playerCategoryFilter !== 'ALL' &&
        p.categoriaId.toLowerCase() !== playerCategoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        playerStatusFilter !== 'ALL' &&
        p.estadoDeportivo.toUpperCase() !== playerStatusFilter
      ) {
        return false;
      }
      if (playerSexFilter !== 'ALL') {
        const s = (p.sexo || '').toUpperCase();
        if (playerSexFilter === 'UNSET') {
          if (s === 'F' || s === 'M' || s === 'NB') return false;
        } else if (s !== playerSexFilter) {
          return false;
        }
      }
      if (selectedTeamFilterId === 'UNASSIGNED') {
        if (teamById.has(p.clubId)) return false;
      } else if (selectedTeamFilterId !== 'ALL') {
        if (p.clubId !== selectedTeamFilterId) return false;
      }
      if (!q) return true;
      return normalizeAdminSearch(
        `${p.nombres} ${p.apellidos} ${p.numeroDocumento} ${p.dorsal} ${p.clubNombre} ${p.categoriaId} ${p.acudienteNombre || ''}`
      ).includes(q);
    });
  }, [
    players,
    playerCategoryFilter,
    playerStatusFilter,
    playerSexFilter,
    selectedTeamFilterId,
    playerSearchQuery,
    teamById,
  ]);

  const totalPlayerPages = Math.max(1, Math.ceil(filteredPlayers.length / PLAYERS_PAGE_SIZE));
  const safePlayerPage = Math.min(playerPage, totalPlayerPages);
  const paginatedPlayers = useMemo(() => {
    const start = (safePlayerPage - 1) * PLAYERS_PAGE_SIZE;
    return filteredPlayers.slice(start, start + PLAYERS_PAGE_SIZE);
  }, [filteredPlayers, safePlayerPage]);

  useEffect(() => {
    setPlayerPage(1);
  }, [
    playerSearchQuery,
    playerCategoryFilter,
    playerStatusFilter,
    playerSexFilter,
    selectedTeamFilterId,
  ]);

  const openPlayersForTeam = (teamId: string) => {
    setSelectedTeamFilterId(teamId);
    setPlayerCategoryFilter('ALL');
    setPlayerStatusFilter('ALL');
    setPlayerSexFilter('ALL');
    setPlayerSearchQuery('');
    setPlayerPage(1);
    setSubTab('deportistas');
  };

  const derivedFromBirthDate = useMemo(
    () => computeImerCategoryFromBirthDate(editPlayerFechaNac),
    [editPlayerFechaNac]
  );

  const isEditBirthOutOfRange = derivedFromBirthDate?.categoryId === 'FUERA_DE_RANGO';

  const effectiveEditCategoria = useMemo(() => {
    if (derivedFromBirthDate && derivedFromBirthDate.categoryId !== 'FUERA_DE_RANGO') {
      return derivedFromBirthDate.categoryId;
    }
    return editPlayerCategoria;
  }, [derivedFromBirthDate, editPlayerCategoria]);

  const compatibleEditTeams = useMemo(
    () =>
      teams.filter(
        (t) => t.categoriaId.toLowerCase() === effectiveEditCategoria.toLowerCase()
      ),
    [teams, effectiveEditCategoria]
  );

  const selectedEditTeam = teamById.get(editPlayerClubId);

  const isEditCategoryValid = Boolean(
    selectedEditTeam &&
      effectiveEditCategoria &&
      !isEditBirthOutOfRange &&
      selectedEditTeam.categoriaId.toLowerCase() === effectiveEditCategoria.toLowerCase()
  );

  const parsedEditDorsal = editPlayerDorsal.trim() ? Number(editPlayerDorsal.trim()) : NaN;
  const isEditDorsalValid =
    Number.isInteger(parsedEditDorsal) && parsedEditDorsal >= 1 && parsedEditDorsal <= 99;

  const editTeamPlayers = useMemo(
    () =>
      editingPlayer
        ? players.filter((p) => p.id !== editingPlayer.id && p.clubId === editPlayerClubId)
        : [],
    [players, editingPlayer, editPlayerClubId]
  );

  const editDorsalConflict =
    editingPlayer && isEditDorsalValid
      ? editTeamPlayers.find((p) => p.dorsal === parsedEditDorsal)
      : undefined;

  const editOccupiedDorsals = useMemo(
    () => [...new Set(editTeamPlayers.map((p) => p.dorsal))].sort((a, b) => a - b),
    [editTeamPlayers]
  );

  const isCustomLegacyPos =
    Boolean(editPlayerPosicion) &&
    !PLAYER_POSITIONS.some((pos) => pos === editPlayerPosicion);

  const normalizedEditPhone = editPlayerAcudienteTelefono.replace(/\D/g, '');
  const isEditPhoneValid =
    normalizedEditPhone.length >= 10 && normalizedEditPhone.length <= 15;

  useEffect(() => {
    if (
      selectedTeamFilterId !== 'ALL' &&
      selectedTeamFilterId !== 'UNASSIGNED' &&
      !teams.some((t) => t.id === selectedTeamFilterId)
    ) {
      setSelectedTeamFilterId('ALL');
    }
  }, [teams, selectedTeamFilterId]);

  useEffect(() => {
    if (isAdmin && subTab === 'actas') {
      apiClient
        .listActas()
        .then(setActas)
        .catch(() => setActas([]));
    }
  }, [isAdmin, subTab]);

  useEffect(() => {
    if (teamsInMatchCategory.length >= 2) {
      const localValid = teamsInMatchCategory.some((t) => t.id === matchLocalId);
      const visitorValid = teamsInMatchCategory.some((t) => t.id === matchVisitorId);
      const nextLocal = localValid ? matchLocalId : teamsInMatchCategory[0].id;
      const nextVisitor =
        visitorValid && matchVisitorId !== nextLocal
          ? matchVisitorId
          : teamsInMatchCategory.find((t) => t.id !== nextLocal)?.id || '';
      if (nextLocal !== matchLocalId) setMatchLocalId(nextLocal);
      if (nextVisitor !== matchVisitorId) setMatchVisitorId(nextVisitor);
    } else {
      if (matchLocalId !== '') setMatchLocalId('');
      if (matchVisitorId !== '') setMatchVisitorId('');
    }
    if (venues.length >= 1 && !venues.some((v) => v.id === matchVenueId)) {
      setMatchVenueId(venues[0].id);
    } else if (venues.length === 0 && matchVenueId !== '') {
      setMatchVenueId('');
    }
  }, [teamsInMatchCategory, venues, matchLocalId, matchVisitorId, matchVenueId]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-500/40 text-sky-400">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-black text-white">Panel de Administración del Piloto</h2>
        <p className="text-sm text-slate-300">
          Esta sección requiere rol <strong>ADMIN_IMER</strong> para gestionar canchas GPS, equipos, programación, sanciones, exportación de datos y cierre (Cláusula 11ª).
        </p>
        <button
          type="button"
          onClick={() => openLoginModal('ADMIN_IMER')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#16325C] hover:bg-blue-900 px-5 py-3 text-xs font-black text-white cursor-pointer"
        >
          <KeyRound className="h-4 w-4 text-[#EFC526]" />
          Ingresar con PIN ADMIN_IMER
        </button>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      await fn();
      await refreshPilotData();
      setFeedback(successMessage);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error ejecutando operación');
    } finally {
      setBusy(false);
    }
  };

  const resetVenueForm = () => {
    setEditingVenueId(null);
    setVenueName('');
    setVenueAddress('');
    setVenueLat('');
    setVenueLng('');
    setVenueMapLinkInput('');
  };

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    const trimmedName = venueName.trim();
    const trimmedAddress = venueAddress.trim();
    const parsedLat = parseFloat(venueLat);
    const parsedLng = parseFloat(venueLng);

    if (!trimmedName) {
      setErrorMsg('El nombre del escenario es obligatorio.');
      return;
    }
    if (!trimmedAddress) {
      setErrorMsg('La dirección o barrio es obligatoria. Ingrésala o selecciónala en el mapa.');
      return;
    }
    if (
      venueLat.trim() === '' ||
      venueLng.trim() === '' ||
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setErrorMsg(
        'Debes indicar latitud y longitud válidas (usa "Seleccionar punto en mapa", "Mi GPS" o pega un enlace de Google Maps).'
      );
      return;
    }

    const normalizedName = normalizeVenueText(trimmedName);
    const normalizedAddress = normalizeVenueText(trimmedAddress);
    const checkAddressDuplicate = !isGenericMunicipalAddress(trimmedAddress);
    const duplicate = venues.find((v) => {
      if (editingVenueId && v.id === editingVenueId) return false;
      return (
        normalizeVenueText(v.nombre) === normalizedName ||
        (checkAddressDuplicate && normalizeVenueText(v.direccion) === normalizedAddress) ||
        areSameCoordinates(v.lat, v.lng, parsedLat, parsedLng)
      );
    });

    if (duplicate) {
      if (normalizeVenueText(duplicate.nombre) === normalizedName) {
        setErrorMsg(`Ya existe un escenario registrado con el nombre "${duplicate.nombre}".`);
      } else if (
        checkAddressDuplicate &&
        normalizeVenueText(duplicate.direccion) === normalizedAddress
      ) {
        setErrorMsg(
          `Ya existe un escenario registrado con esa misma dirección ("${duplicate.nombre}").`
        );
      } else {
        setErrorMsg(
          `Ya existe un escenario registrado en esas mismas coordenadas ("${duplicate.nombre}").`
        );
      }
      return;
    }

    const wasEditing = Boolean(editingVenueId);
    await runAction(async () => {
      await apiClient.upsertVenue({
        id: editingVenueId ?? undefined,
        nombre: trimmedName,
        direccion: trimmedAddress,
        lat: parsedLat,
        lng: parsedLng,
        googleMapsUrl: buildGoogleMapsUrl(parsedLat, parsedLng),
      });
      resetVenueForm();
    }, wasEditing ? 'Escenario GPS actualizado correctamente.' : 'Cancha GPS guardada correctamente.');
  };

  const handleStartEditVenue = (venue: BackendVenue) => {
    setEditingVenueId(venue.id);
    setVenueName(venue.nombre);
    setVenueAddress(venue.direccion);
    setVenueLat(formatCoord(venue.lat));
    setVenueLng(formatCoord(venue.lng));
    setVenueMapLinkInput('');
    setConfirmDeleteVenueId(null);
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleDeleteVenue = async (venue: BackendVenue) => {
    await runAction(async () => {
      await apiClient.deleteVenue(venue.id);
      if (editingVenueId === venue.id) {
        resetVenueForm();
      }
      setConfirmDeleteVenueId(null);
    }, `Escenario "${venue.nombre}" eliminado correctamente.`);
  };

  const handleVenueMapConfirm = (selection: VenueMapSelection) => {
    setVenueLat(formatCoord(selection.lat));
    setVenueLng(formatCoord(selection.lng));
    if (selection.applySuggestedName && selection.suggestedName) {
      setVenueName(selection.suggestedName);
    }
    if (selection.applySuggestedAddress && selection.suggestedAddress) {
      setVenueAddress(selection.suggestedAddress);
    }
    setErrorMsg(null);
    setFeedback(
      `Ubicación seleccionada en mapa (${formatCoord(selection.lat)}, ${formatCoord(selection.lng)}).`
    );
  };

  const handleVenueMapLinkChange = (value: string) => {
    setVenueMapLinkInput(value);
    const parsed = parseMapInput(value);
    if (parsed) {
      setVenueLat(formatCoord(parsed.lat));
      setVenueLng(formatCoord(parsed.lng));
      if (parsed.label && !venueName.trim()) {
        setVenueName(parsed.label);
      }
      setErrorMsg(null);
      setFeedback(
        `Coordenadas extraídas del enlace (${formatCoord(parsed.lat)}, ${formatCoord(parsed.lng)}).`
      );
    }
  };

  const handleQuickVenueGps = () => {
    if (!navigator.geolocation) {
      setFeedback(null);
      setErrorMsg('Tu navegador no soporta geolocalización GPS.');
      return;
    }
    setLocatingVenueGps(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingVenueGps(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setVenueLat(formatCoord(lat));
        setVenueLng(formatCoord(lng));
        setFeedback(`Ubicación GPS actual capturada (${formatCoord(lat)}, ${formatCoord(lng)}).`);
      },
      (err) => {
        setLocatingVenueGps(false);
        setFeedback(null);
        setErrorMsg(
          err.code === err.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado. Puedes elegir el punto manualmente en el mapa.'
            : 'No se pudo obtener la ubicación GPS actual.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const resetTeamForm = () => {
    setEditingTeamId(null);
    setTeamName('');
    setTeamBarrio('');
    setTeamCategoria(selectedCategoria);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    const trimmedName = teamName.trim();
    const trimmedBarrio = teamBarrio.trim();
    const trimmedCategoria = teamCategoria.trim() || selectedCategoria;

    if (!trimmedName) {
      setErrorMsg('El nombre del club o escuela es obligatorio.');
      return;
    }

    const normalizedName = normalizeVenueText(trimmedName);
    const normalizedCat = normalizeVenueText(trimmedCategoria);
    const duplicate = teams.find((t) => {
      if (editingTeamId && t.id === editingTeamId) return false;
      return (
        normalizeVenueText(t.nombre) === normalizedName &&
        normalizeVenueText(t.categoriaId) === normalizedCat
      );
    });

    if (duplicate) {
      setErrorMsg(
        `Ya existe un equipo llamado "${duplicate.nombre}" en la categoría ${duplicate.categoriaId}.`
      );
      return;
    }

    const wasEditing = Boolean(editingTeamId);
    await runAction(async () => {
      await apiClient.upsertTeam({
        id: editingTeamId ?? undefined,
        nombre: trimmedName,
        barrio: trimmedBarrio || 'Rionegro',
        categoriaId: trimmedCategoria,
      });
      setSelectedCategoria(trimmedCategoria);
      resetTeamForm();
    }, wasEditing ? 'Equipo actualizado y tablero sincronizado.' : 'Equipo guardado y tablero actualizado.');
  };

  const handleStartEditTeam = (team: BackendTeam) => {
    setEditingTeamId(team.id);
    setTeamName(team.nombre);
    setTeamBarrio(team.barrio);
    setTeamCategoria(team.categoriaId);
    setConfirmDeleteTeamId(null);
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleDeleteTeam = async (team: BackendTeam) => {
    await runAction(async () => {
      await apiClient.deleteTeam(team.id);
      if (editingTeamId === team.id) {
        resetTeamForm();
      }
      if (selectedTeamFilterId === team.id) {
        setSelectedTeamFilterId('ALL');
      }
      setConfirmDeleteTeamId(null);
    }, `Equipo "${team.nombre} (${team.categoriaId})" eliminado correctamente.`);
  };

  const handleQuickAssignPlayerTeam = async (player: BackendPlayer, nextClubId: string) => {
    if (!nextClubId || nextClubId === player.clubId) return;
    const targetTeam = teamById.get(nextClubId);
    if (targetTeam && targetTeam.categoriaId.toLowerCase() !== player.categoriaId.toLowerCase()) {
      setFeedback(null);
      setErrorMsg(
        `Regla de categoría IMER: ${player.nombres} ${player.apellidos} pertenece a categoría ${player.categoriaId} y no puede asociarse a "${targetTeam.nombre}" (${targetTeam.categoriaId}).`
      );
      return;
    }
    const dorsalConflict = players.find(
      (other) =>
        other.id !== player.id && other.clubId === nextClubId && other.dorsal === player.dorsal
    );
    if (dorsalConflict && targetTeam) {
      setFeedback(null);
      setErrorMsg(
        `No se puede mover a ${player.nombres} ${player.apellidos} al equipo "${targetTeam.nombre}": el dorsal #${player.dorsal} ya está ocupado por ${dorsalConflict.nombres} ${dorsalConflict.apellidos}. Edita su dorsal primero.`
      );
      return;
    }
    await runAction(
      async () => {
        await apiClient.updatePlayer(player.id, { clubId: nextClubId });
      },
      targetTeam
        ? `${player.nombres} ${player.apellidos} asociado a ${targetTeam.nombre} (${targetTeam.categoriaId}).`
        : 'Equipo del deportista actualizado.'
    );
  };

  const handleStartEditPlayer = (player: BackendPlayer) => {
    setEditingPlayer(player);
    setEditPlayerNombres(player.nombres);
    setEditPlayerApellidos(player.apellidos);
    setEditPlayerTipoDoc(player.tipoDocumento || 'TI');
    setEditPlayerNumDoc(player.numeroDocumento || '');
    setEditPlayerFechaNac(player.fechaNacimiento || '');
    setEditPlayerSexo(
      player.sexo === 'M' || player.sexo === 'F' || player.sexo === 'NB' ? player.sexo : ''
    );
    setEditPlayerCategoria(player.categoriaId || selectedCategoria);
    setEditPlayerClubId(player.clubId || '');
    setEditPlayerDorsal(player.dorsal ? String(player.dorsal) : '');
    setEditPlayerPosicion(
      player.posicion && player.posicion !== 'Sin definir' && player.posicion !== 'Jugador'
        ? player.posicion
        : ''
    );
    setEditPlayerEpsEntidad(player.epsEntidad || '');
    setEditPlayerEpsEstado(player.epsEstado || 'ACTIVO');
    setEditPlayerAcudienteTipoDoc(player.acudienteTipoDocumento || 'CC');
    setEditPlayerAcudienteNumDoc(player.acudienteNumeroDocumento || '');
    setEditPlayerAcudienteNombre(player.acudienteNombre || '');
    setEditPlayerAcudienteTelefono(player.acudienteTelefono || '');
    setEditPlayerEstado(
      player.estadoDeportivo === 'SANCIONADO'
        ? 'SANCIONADO'
        : player.estadoDeportivo === 'INHABILITADO'
        ? 'INHABILITADO'
        : 'HABILITADO'
    );
    setEditPlayerMotivo(player.motivoEstado || '');
    setEditPlayerFotoDataUrl(player.fotoDataUrl || '');
    setEditPlayerFotoChanged(false);
    setEditPhotoCameraOpen(false);
    if (editPhotoInputRef.current) editPhotoInputRef.current.value = '';
    setEditPlayerError(null);
    setConfirmDeletePlayerId(null);
  };

  const handleEditPhotoCameraConfirm = (result: CameraCaptureResult) => {
    setEditPlayerFotoDataUrl(result.dataUrl);
    setEditPlayerFotoChanged(true);
    setEditPlayerError(null);
    if (editPhotoInputRef.current) editPhotoInputRef.current.value = '';
    setEditPhotoCameraOpen(false);
  };

  const handleEditPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditPlayerError(null);
    try {
      const compressed = await compressPortraitPhoto(file);
      setEditPlayerFotoDataUrl(compressed.dataUrl);
      setEditPlayerFotoChanged(true);
    } catch (err: unknown) {
      setEditPlayerError(
        err instanceof Error ? err.message : 'No se pudo procesar la fotografía del deportista.'
      );
    }
  };

  const handleSavePlayerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlayer) return;
    setEditPlayerError(null);

    if (!editPlayerNombres.trim()) {
      setEditPlayerError('El nombre del deportista es obligatorio.');
      return;
    }
    if (!editPlayerNumDoc.trim()) {
      setEditPlayerError('El número de documento es obligatorio.');
      return;
    }
    if (isEditBirthOutOfRange) {
      setEditPlayerError(
        'La fecha de nacimiento está fuera del rango de categorías IMER (5 a 18 años).'
      );
      return;
    }
    if (!isEditCategoryValid) {
      setEditPlayerError(
        `Regla de categoría IMER: el deportista pertenece a categoría ${effectiveEditCategoria} y debe asociarse a un equipo de esa categoría.`
      );
      return;
    }
    if (!isEditDorsalValid) {
      setEditPlayerError('El dorsal es obligatorio y debe ser un número entero entre 1 y 99.');
      return;
    }
    if (editDorsalConflict) {
      setEditPlayerError(
        `El dorsal #${parsedEditDorsal} ya está ocupado por ${editDorsalConflict.nombres} ${editDorsalConflict.apellidos} en este equipo.`
      );
      return;
    }
    if (!isEditPhoneValid) {
      setEditPlayerError(
        'El teléfono / WhatsApp del acudiente es obligatorio y debe contener entre 10 y 15 dígitos.'
      );
      return;
    }

    const payload: UpdatePlayerPayload = {
      nombres: editPlayerNombres.trim(),
      apellidos: editPlayerApellidos.trim(),
      tipoDocumento: editPlayerTipoDoc,
      numeroDocumento: editPlayerNumDoc.trim(),
      fechaNacimiento: editPlayerFechaNac.trim(),
      sexo: editPlayerSexo,
      categoriaId: effectiveEditCategoria,
      clubId: editPlayerClubId,
      dorsal: parsedEditDorsal,
      posicion: editPlayerPosicion.trim() || 'Sin definir',
      epsEntidad: editPlayerEpsEntidad.trim() || 'EPS VERIFICADA',
      epsEstado: editPlayerEpsEstado,
      acudienteTipoDocumento: editPlayerAcudienteTipoDoc,
      acudienteNumeroDocumento: editPlayerAcudienteNumDoc.trim(),
      acudienteNombre: editPlayerAcudienteNombre.trim(),
      acudienteTelefono: normalizedEditPhone,
      estadoDeportivo: editPlayerEstado,
      motivoEstado: editPlayerMotivo.trim(),
      ...(editPlayerFotoChanged ? { fotoDataUrl: editPlayerFotoDataUrl } : {}),
    };

    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      await apiClient.updatePlayer(editingPlayer.id, payload);
      await refreshPilotData();
      setFeedback(
        `Deportista "${editPlayerNombres.trim().toUpperCase()} ${editPlayerApellidos
          .trim()
          .toUpperCase()}" actualizado correctamente.`
      );
      setEditingPlayer(null);
    } catch (err: unknown) {
      setEditPlayerError(
        err instanceof Error ? err.message : 'No fue posible actualizar el deportista.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePlayer = async (player: BackendPlayer) => {
    await runAction(async () => {
      await apiClient.deletePlayer(player.id);
      if (editingPlayer?.id === player.id) {
        setEditingPlayer(null);
      }
      setConfirmDeletePlayerId(null);
    }, `Deportista "${player.nombres} ${player.apellidos}" eliminado correctamente.`);
  };

  const toLocalDateTimeInput = (iso?: string): string => {
    if (!iso) return '2026-11-28T14:00';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '2026-11-28T14:00';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  };

  const formatAdminMatchDate = (iso?: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  };

  const isMatchLocked = (m: BackendMatch): boolean =>
    m.estado !== 'PROGRAMADO' || m.eventos.length > 0 || Boolean(m.acta?.firmada);

  const resetMatchForm = () => {
    setEditingMatchId(null);
    setMatchFecha('Jornada Piloto 1');
    setMatchScheduled('2026-11-28T14:00');
    setMatchReferee('Carlos Mario Gómez');
  };

  const handleStartEditMatch = (m: BackendMatch) => {
    if (isMatchLocked(m)) return;
    setEditingMatchId(m.id);
    setConfirmDeleteMatchId(null);
    setMatchCategoria(m.categoriaId);
    setMatchLocalId(m.localTeamId);
    setMatchVisitorId(m.visitorTeamId);
    setMatchVenueId(m.venueId);
    setMatchFecha(m.fechaTorneo || 'Jornada Piloto 1');
    setMatchScheduled(toLocalDateTimeInput(m.scheduledAtISO));
    setMatchReferee(m.arbitroNombre || '');
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleSaveMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchLocalId || !matchVisitorId || !matchVenueId) {
      setErrorMsg('Selecciona equipo local, equipo visitante y escenario GPS antes de guardar el partido.');
      return;
    }
    if (matchLocalId === matchVisitorId) {
      setErrorMsg('El equipo local y el equipo visitante no pueden ser el mismo.');
      return;
    }
    const payload = {
      categoriaId: matchCategoria,
      localTeamId: matchLocalId,
      visitorTeamId: matchVisitorId,
      venueId: matchVenueId,
      fechaTorneo: matchFecha.trim(),
      scheduledAtISO: new Date(matchScheduled).toISOString(),
      arbitroNombre: matchReferee.trim(),
    };
    if (editingMatchId) {
      await runAction(async () => {
        await apiClient.updateMatch(editingMatchId, payload);
        setSelectedCategoria(matchCategoria);
        resetMatchForm();
      }, 'Partido actualizado correctamente.');
    } else {
      await runAction(async () => {
        await apiClient.upsertMatch(payload);
        setSelectedCategoria(matchCategoria);
      }, 'Partido programado correctamente.');
    }
  };

  const handleDeleteMatch = async (m: BackendMatch) => {
    if (isMatchLocked(m)) return;
    await runAction(async () => {
      await apiClient.deleteMatch(m.id);
      if (editingMatchId === m.id) {
        resetMatchForm();
      }
      setConfirmDeleteMatchId(null);
    }, `Partido "${m.localTeamNombre} vs ${m.visitorTeamNombre}" eliminado correctamente.`);
  };

  const handleTogglePlayerStatus = async (
    playerId: string,
    nextStatus: 'HABILITADO' | 'SANCIONADO'
  ) => {
    await runAction(async () => {
      await apiClient.updatePlayerStatus(
        playerId,
        nextStatus,
        nextStatus === 'HABILITADO'
          ? 'Habilitado por administración IMER'
          : 'Sanción administrativa registrada en panel'
      );
    }, `Estado del jugador actualizado a ${nextStatus}.`);
  };

  const handleExportCsv = async () => {
    setErrorMsg(null);
    try {
      const csv = await apiClient.exportCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rionegro-play-piloto-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback('Archivo CSV descargado.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo exportar CSV');
    }
  };

  const handleExportJson = async () => {
    setErrorMsg(null);
    try {
      const json = await apiClient.exportJson();
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rionegro-play-piloto-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback('Archivo JSON descargado.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo exportar JSON');
    }
  };

  const handlePurge = async () => {
    if (purgeConfirmText.trim().toUpperCase() !== 'PURGAR') return;
    await runAction(async () => {
      const res = await apiClient.purgePilotData();
      setPurgeConfirmText('');
      setActas([]);
      setFeedback(
        `Purga Cláusula 11ª completada: ${res.deletedPlayers} jugadores, ${res.deletedMatches} partidos, ${res.deletedBoards} tableros eliminados.`
      );
    }, 'Datos personales del piloto eliminados según Cláusula 11ª.');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">
            Operación Piloto IMER • Rol {authSession.role}
          </span>
          <h2 className="text-xl font-black text-white">Panel de Administración Básico</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'canchas', label: '1. Canchas GPS', icon: <MapPin className="h-3.5 w-3.5" /> },
            { id: 'equipos', label: `2. Equipos (${teams.length})`, icon: <Shield className="h-3.5 w-3.5" /> },
            { id: 'deportistas', label: `3. Deportistas (${players.length})`, icon: <Users className="h-3.5 w-3.5" /> },
            { id: 'partidos', label: '4. Partidos', icon: <Calendar className="h-3.5 w-3.5" /> },
            { id: 'actas', label: '5. Actas y Veeduría', icon: <FileCheck2 className="h-3.5 w-3.5" /> },
            { id: 'cierre', label: '6. Exportar / Purga', icon: <Download className="h-3.5 w-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as AdminSubTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#009FE3] text-slate-950'
                  : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-2.5 text-xs font-bold text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-xs font-bold text-rose-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. CANCHAS GPS */}
      {subTab === 'canchas' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleSaveVenue}
            className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">
                {editingVenueId ? 'Editar Escenario con GPS' : 'Registrar Escenario con GPS'}
              </h3>
              {editingVenueId && (
                <button
                  type="button"
                  onClick={() => {
                    resetVenueForm();
                    setErrorMsg(null);
                    setFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-slate-500 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Cancelar edición
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Nombre del escenario *
              </label>
              <input
                type="text"
                required
                placeholder="Nombre (ej. Campo Santander)"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Dirección / Barrio *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Calle 47 #50-20, Centro (o selecciona en mapa)"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            {/* Selector interactivo de mapa (Google Maps + Respaldo Leaflet) y GPS */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMapPickerOpen(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#16325C] hover:bg-blue-900 px-3.5 py-2 text-xs font-black text-white cursor-pointer"
              >
                <MapIcon className="h-4 w-4 text-[#EFC526]" />
                Seleccionar punto en mapa
              </button>
              <button
                type="button"
                onClick={handleQuickVenueGps}
                disabled={locatingVenueGps}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-sky-400 px-3 py-2 text-xs font-extrabold text-sky-300 cursor-pointer"
                title="Usar mi ubicación GPS actual"
              >
                {locatingVenueGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5" />
                )}
                Mi GPS
              </button>
            </div>

            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={venueMapLinkInput}
                onChange={(e) => handleVenueMapLinkChange(e.target.value)}
                placeholder="Opcional: pega un enlace de Google Maps para extraer lat/lng"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-400">Latitud *</label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Ej. 6.153600"
                  value={venueLat}
                  onChange={(e) => setVenueLat(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-400">Longitud *</label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Ej. -75.374200"
                  value={venueLng}
                  onChange={(e) => setVenueLng(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
            >
              {editingVenueId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editingVenueId ? 'Guardar Cambios' : 'Guardar Cancha GPS'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-black text-white">Canchas Registradas ({venues.length})</h3>
            {venues.length === 0 ? (
              <p className="text-xs text-slate-400">No hay canchas guardadas en el backend aún.</p>
            ) : (
              <div className="space-y-2">
                {venues.map((v) => (
                  <div
                    key={v.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-950 px-3.5 py-2.5 text-xs ${
                      editingVenueId === v.id
                        ? 'border-sky-500 ring-1 ring-sky-500/40'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-white truncate">{v.nombre}</p>
                      <p className="text-slate-400 truncate">
                        {v.direccion} • ({v.lat}, {v.lng})
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href={v.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-300"
                      >
                        <MapPin className="h-3 w-3" />
                        Ver Mapa
                      </a>
                      <button
                        type="button"
                        onClick={() => handleStartEditVenue(v)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                        title="Editar escenario"
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </button>

                      {confirmDeleteVenueId === v.id ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                          <span>¿Eliminar?</span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteVenue(v)}
                            className="rounded bg-rose-600 hover:bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white cursor-pointer"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVenueId(null)}
                            className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 cursor-pointer"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVenueId(v.id)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                          title="Eliminar escenario"
                        >
                          <Trash2 className="h-3 w-3" />
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. EQUIPOS Y JUGADORES */}
      {subTab === 'equipos' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleSaveTeam}
            className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">
                {editingTeamId ? 'Editar Equipo' : 'Crear Equipo'}
              </h3>
              {editingTeamId && (
                <button
                  type="button"
                  onClick={() => {
                    resetTeamForm();
                    setErrorMsg(null);
                    setFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-slate-500 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Cancelar edición
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Nombre del Club / Escuela *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Forjadores"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Barrio / Vereda
              </label>
              <input
                type="text"
                placeholder="Ej. El Porvenir"
                value={teamBarrio}
                onChange={(e) => setTeamBarrio(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Categoría *
              </label>
              <select
                value={teamCategoria}
                onChange={(e) => setTeamCategoria(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    Categoría: {cat}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
            >
              {editingTeamId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editingTeamId ? 'Guardar Cambios' : 'Guardar Equipo'}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('inscripcion-ia')}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-sky-300 hover:border-sky-400 cursor-pointer"
            >
              Inscribir Deportista con IA →
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            {/* Registered Teams */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-white">
                  Equipos Registrados ({filteredTeams.length}
                  {filteredTeams.length !== teams.length ? ` de ${teams.length}` : ''})
                </h3>
                <p className="text-[11px] text-slate-400">
                  Usa <strong>Ver deportistas</strong> para abrir la nómina filtrada en la pestaña Deportistas
                </p>
              </div>

              {teams.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={teamCategoryFilter}
                    onChange={(e) => setTeamCategoryFilter(e.target.value)}
                    aria-label="Filtrar equipos por categoría"
                    className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="ALL">Todas las categorías</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={teamSearchQuery}
                      onChange={(e) => setTeamSearchQuery(e.target.value)}
                      placeholder="Buscar equipo o barrio..."
                      className="w-44 sm:w-52 rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-7 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                    />
                    {teamSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setTeamSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {teams.length === 0 ? (
              <p className="text-xs text-slate-400">
                Aún no hay equipos registrados en el backend del piloto.
              </p>
            ) : filteredTeams.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-center text-xs text-slate-400 space-y-2">
                <p>Ningún equipo coincide con el filtro actual.</p>
                <button
                  type="button"
                  onClick={() => {
                    setTeamCategoryFilter('ALL');
                    setTeamSearchQuery('');
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-[11px] font-bold text-sky-300 cursor-pointer"
                >
                  Limpiar filtros
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[34rem] overflow-auto pr-1">
                {filteredTeams.map((t) => {
                  const count = playerCountByTeamId.get(t.id) || 0;
                  const isEditingThis = editingTeamId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-950 px-3.5 py-2.5 text-xs ${
                        isEditingThis
                          ? 'border-sky-500 ring-1 ring-sky-500/40'
                          : 'border-slate-800'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-white truncate">{t.nombre}</span>
                          <span className="rounded bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] font-black text-sky-300">
                            {t.categoriaId}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          Barrio/Vereda: {t.barrio || 'Rionegro'} · {count}{' '}
                          {count === 1 ? 'deportista inscrito' : 'deportistas inscritos'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPlayersForTeam(t.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-300 cursor-pointer"
                          title="Abrir panel de Deportistas filtrado para este equipo"
                        >
                          <Users className="h-3 w-3" />
                          Ver deportistas ({count})
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEditTeam(t)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                          title="Editar equipo"
                        >
                          <Pencil className="h-3 w-3" />
                          Editar
                        </button>

                        {confirmDeleteTeamId === t.id ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                            <span>¿Eliminar?</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteTeam(t)}
                              className="rounded bg-rose-600 hover:bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white cursor-pointer"
                            >
                              Sí
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTeamId(null)}
                              className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 cursor-pointer"
                            >
                              No
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTeamId(t.id)}
                            disabled={busy}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                            title="Eliminar equipo"
                          >
                            <Trash2 className="h-3 w-3" />
                            Eliminar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. DEPORTISTAS */}
      {subTab === 'deportistas' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-white">
                  Deportistas Inscritos ({filteredPlayers.length}
                  {filteredPlayers.length !== players.length ? ` de ${players.length}` : ''})
                </h3>
                {players.length > 0 && (
                  <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                    F: {sexSummary.f} · M: {sexSummary.m}
                    {sexSummary.nb > 0 ? ` · NB: ${sexSummary.nb}` : ''}
                    {sexSummary.unset > 0 ? ` · Sin definir: ${sexSummary.unset}` : ''}
                  </span>
                )}
                {selectedTeamFilterId !== 'ALL' && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                    {selectedTeamFilterId === 'UNASSIGNED'
                      ? 'Sin equipo válido'
                      : `Equipo: ${teamById.get(selectedTeamFilterId)?.nombre || selectedTeamFilterId}`}
                    <button
                      type="button"
                      onClick={() => setSelectedTeamFilterId('ALL')}
                      title="Quitar filtro de equipo"
                      className="hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Filtra por categoría, equipo, estado deportivo o busca por nombre, documento y dorsal.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSubTab('equipos')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-sky-400 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer"
              >
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                Ir a Equipos
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('inscripcion-ia')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-black text-white cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Inscribir Deportista
              </button>
            </div>
          </div>

          {players.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative lg:col-span-3">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={playerSearchQuery}
                  onChange={(e) => setPlayerSearchQuery(e.target.value)}
                  placeholder="Buscar nombre, doc, dorsal..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-7 py-2 text-xs text-white outline-none focus:border-sky-400"
                />
                {playerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={playerCategoryFilter}
                onChange={(e) => {
                  setPlayerCategoryFilter(e.target.value);
                  setSelectedTeamFilterId('ALL');
                }}
                aria-label="Filtrar deportistas por categoría"
                className="lg:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Todas las categorías</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={selectedTeamFilterId}
                onChange={(e) => setSelectedTeamFilterId(e.target.value)}
                aria-label="Filtrar deportistas por equipo"
                className="lg:col-span-3 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Todos los equipos ({players.length})</option>
                {teamsForPlayerFilter.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre} ({t.categoriaId}) — {playerCountByTeamId.get(t.id) || 0}
                  </option>
                ))}
                {unassignedPlayersCount > 0 && (
                  <option value="UNASSIGNED">
                    Sin equipo válido ({unassignedPlayersCount})
                  </option>
                )}
              </select>

              <select
                value={playerSexFilter}
                onChange={(e) => setPlayerSexFilter(e.target.value)}
                aria-label="Filtrar deportistas por sexo"
                className="lg:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Sexo: Todos</option>
                <option value="F">Femenino (F)</option>
                <option value="M">Masculino (M)</option>
                <option value="NB">No binario (NB)</option>
                <option value="UNSET">Sin especificar</option>
              </select>

              <select
                value={playerStatusFilter}
                onChange={(e) => setPlayerStatusFilter(e.target.value)}
                aria-label="Filtrar deportistas por estado deportivo"
                className="lg:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Todos los estados</option>
                <option value="HABILITADO">Habilitados</option>
                <option value="SANCIONADO">Sancionados</option>
                <option value="INHABILITADO">Inhabilitados</option>
              </select>
            </div>
          )}

          {(playerSearchQuery ||
            playerCategoryFilter !== 'ALL' ||
            selectedTeamFilterId !== 'ALL' ||
            playerSexFilter !== 'ALL' ||
            playerStatusFilter !== 'ALL') && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Mostrando <strong className="text-slate-200">{filteredPlayers.length}</strong> de{' '}
                {players.length} deportista(s)
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedTeamFilterId('ALL');
                  setPlayerCategoryFilter('ALL');
                  setPlayerSexFilter('ALL');
                  setPlayerStatusFilter('ALL');
                  setPlayerSearchQuery('');
                }}
                className="font-bold text-sky-400 hover:underline cursor-pointer"
              >
                Limpiar todos los filtros
              </button>
            </div>
          )}

          {players.length === 0 ? (
            <p className="text-xs text-slate-400">
              Aún no hay jugadores registrados en el backend del piloto.
            </p>
          ) : filteredPlayers.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-center text-xs text-slate-400 space-y-2">
              <p>Ningún deportista coincide con los filtros seleccionados.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedTeamFilterId('ALL');
                  setPlayerCategoryFilter('ALL');
                  setPlayerSexFilter('ALL');
                  setPlayerStatusFilter('ALL');
                  setPlayerSearchQuery('');
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-sky-300 cursor-pointer"
              >
                Ver todos los deportistas
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {paginatedPlayers.map((p) => {
                  const ok = p.estadoDeportivo === 'HABILITADO';
                  const assignedTeam = teamById.get(p.clubId);
                  const categoryMismatch = Boolean(
                    assignedTeam &&
                      assignedTeam.categoriaId.toLowerCase() !== p.categoriaId.toLowerCase()
                  );
                  const compatibleTeams = teams.filter(
                    (t) => t.categoriaId.toLowerCase() === p.categoriaId.toLowerCase()
                  );

                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        {p.fotoDataUrl ? (
                          <img
                            src={p.fotoDataUrl}
                            alt={`${p.nombres} ${p.apellidos}`}
                            className="h-10 w-10 shrink-0 rounded-xl object-cover border border-[#EFC526]/60"
                          />
                        ) : (
                          <div className="imer-solid-dark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#16325C] text-xs font-black text-white">
                            {`${(p.nombres || '?')[0] || ''}${(p.apellidos || '')[0] || ''}`.toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-white">
                              {p.nombres} {p.apellidos}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                              #{p.dorsal}
                              {p.posicion &&
                              p.posicion !== 'Sin definir' &&
                              p.posicion !== 'Jugador'
                                ? ` · ${p.posicion}`
                                : ''}
                            </span>
                            {assignedTeam ? (
                              <span className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-black text-sky-300">
                                Equipo: {assignedTeam.nombre} ({assignedTeam.categoriaId})
                              </span>
                            ) : (
                              <span className="rounded border border-amber-500/40 bg-amber-950/35 px-2 py-0.5 text-[10px] font-black text-amber-200">
                                Sin equipo vinculado ({p.clubNombre || p.clubId})
                              </span>
                            )}
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-black ${
                                ok
                                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {p.estadoDeportivo}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-400">
                            {p.tipoDocumento} {p.numeroDocumento}
                            {p.sexo ? ` · Sexo: ${p.sexo}` : ''} · Categoría: {p.categoriaId} ({p.edad} años) · EPS: {p.epsEntidad} ({p.epsEstado}) ·{' '}
                            {p.acudienteTelefono
                              ? `Tel. acudiente: ${p.acudienteTelefono}`
                              : 'Sin teléfono de acudiente'}{' '}
                            · {p.motivoEstado}
                          </p>

                          {categoryMismatch && assignedTeam && (
                            <p className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-950/40 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                              <AlertTriangle className="h-3 w-3 shrink-0 text-rose-400" />
                              Categoría del deportista ({p.categoriaId}) ≠ equipo ({assignedTeam.categoriaId}) — reasigna a un equipo {p.categoriaId}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-[11px] font-bold text-slate-400">
                            Equipo asignado:
                          </label>
                          <select
                            value={assignedTeam ? p.clubId : ''}
                            disabled={busy || compatibleTeams.length === 0}
                            onChange={(e) =>
                              void handleQuickAssignPlayerTeam(p, e.target.value)
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-60"
                          >
                            {!assignedTeam && (
                              <option value="" disabled>
                                Sin equipo válido — seleccionar...
                              </option>
                            )}
                            {categoryMismatch && assignedTeam && (
                              <option value={assignedTeam.id} disabled>
                                ⚠️ {assignedTeam.nombre} ({assignedTeam.categoriaId}) — categoría inválida
                              </option>
                            )}
                            {compatibleTeams.length === 0 ? (
                              <option value="" disabled>
                                Sin equipos en {p.categoriaId} — créalo primero
                              </option>
                            ) : (
                              compatibleTeams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.nombre} ({t.categoriaId})
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEditPlayer(p)}
                            disabled={busy}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                            title="Editar datos y equipo del deportista"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleTogglePlayerStatus(p.id, ok ? 'SANCIONADO' : 'HABILITADO')
                            }
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-black cursor-pointer ${
                              ok
                                ? 'bg-rose-600/25 border border-rose-500/40 text-rose-200'
                                : 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-200'
                            }`}
                          >
                            {ok ? 'Sancionar' : 'Habilitar'}
                          </button>

                          {confirmDeletePlayerId === p.id ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                              <span>¿Eliminar?</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeletePlayer(p)}
                                className="rounded bg-rose-600 hover:bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white cursor-pointer"
                              >
                                Sí
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlayerId(null)}
                                className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 cursor-pointer"
                              >
                                No
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePlayerId(p.id)}
                              disabled={busy}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                              title="Eliminar deportista"
                            >
                              <Trash2 className="h-3 w-3" />
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPlayerPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs text-slate-400">
                  <span>
                    Página <strong className="text-white">{safePlayerPage}</strong> de{' '}
                    <strong className="text-white">{totalPlayerPages}</strong> ({filteredPlayers.length}{' '}
                    deportistas)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePlayerPage <= 1}
                      onClick={() => setPlayerPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-700 bg-slate-950 hover:border-sky-400 disabled:opacity-40 px-3 py-1 text-[11px] font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Anterior
                    </button>
                    <button
                      type="button"
                      disabled={safePlayerPage >= totalPlayerPages}
                      onClick={() => setPlayerPage((p) => Math.min(totalPlayerPages, p + 1))}
                      className="rounded-lg border border-slate-700 bg-slate-950 hover:border-sky-400 disabled:opacity-40 px-3 py-1 text-[11px] font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Siguiente
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. PARTIDOS */}
      {subTab === 'partidos' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleSaveMatch}
            className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">
                {editingMatchId ? 'Editar Partido Programado' : 'Programar Partido Piloto'}
              </h3>
              {editingMatchId && (
                <button
                  type="button"
                  onClick={resetMatchForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Cancelar
                </button>
              )}
            </div>
            <select
              value={matchCategoria}
              onChange={(e) => setMatchCategoria(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  Categoría: {cat}
                </option>
              ))}
            </select>
            {teamsInMatchCategory.length < 2 && (
              <p className="text-[11px] font-semibold text-amber-300">
                Crea al menos 2 equipos en {matchCategoria} para programar un partido.
              </p>
            )}
            <select
              value={matchLocalId}
              onChange={(e) => setMatchLocalId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="">Selecciona Equipo Local ({matchCategoria})</option>
              {teamsInMatchCategory.map((t) => (
                <option key={t.id} value={t.id}>
                  Local: {t.nombre}
                </option>
              ))}
            </select>
            <select
              value={matchVisitorId}
              onChange={(e) => setMatchVisitorId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="">Selecciona Equipo Visitante ({matchCategoria})</option>
              {teamsInMatchCategory.map((t) => (
                <option key={t.id} value={t.id}>
                  Visitante: {t.nombre}
                </option>
              ))}
            </select>
            <select
              value={matchVenueId}
              onChange={(e) => setMatchVenueId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="">Selecciona Cancha GPS</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={matchFecha}
              onChange={(e) => setMatchFecha(e.target.value)}
              placeholder="Jornada"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="datetime-local"
              value={matchScheduled}
              onChange={(e) => setMatchScheduled(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              value={matchReferee}
              onChange={(e) => setMatchReferee(e.target.value)}
              placeholder="Árbitro asignado"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
              >
                {editingMatchId ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {editingMatchId ? 'Guardar Cambios' : 'Programar Partido'}
              </button>
              {editingMatchId && (
                <button
                  type="button"
                  onClick={resetMatchForm}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">Partidos en el Sistema ({matches.length})</h3>
              {matches.length > 3 && (
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={matchListSearch}
                    onChange={(e) => setMatchListSearch(e.target.value)}
                    placeholder="Buscar equipo, categoría, cancha..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-7 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                  />
                  {matchListSearch && (
                    <button
                      type="button"
                      onClick={() => setMatchListSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {matches
              .filter((m) => {
                const q = matchListSearch.trim().toLowerCase();
                if (!q) return true;
                return `${m.categoriaId} ${m.localTeamNombre} ${m.visitorTeamNombre} ${m.venueNombre} ${m.arbitroNombre} ${m.fechaTorneo} ${m.estado}`
                  .toLowerCase()
                  .includes(q);
              })
              .map((m) => {
                const isEditing = editingMatchId === m.id;
                const isConfirmingDelete = confirmDeleteMatchId === m.id;
                const isSealed = Boolean(m.acta?.firmada);
                const locked = isMatchLocked(m);
                const dt = formatAdminMatchDate(m.scheduledAtISO);
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                      isEditing
                        ? 'border-sky-500 bg-sky-950/25'
                        : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-black text-white">
                          {m.localTeamNombre} ({m.golesLocal}) vs ({m.golesVisitante}){' '}
                          {m.visitorTeamNombre}
                        </p>
                        <p className="text-slate-400">
                          {m.categoriaId} · {m.fechaTorneo}
                          {dt ? ` · ${dt}` : ''} · {m.venueNombre} · Árbitro: {m.arbitroNombre}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono font-bold text-[#EFC526]">
                          {m.estado}
                          {isSealed ? ' · ACTA ✓' : ''}
                        </span>
                        <button
                          type="button"
                          disabled={busy || locked}
                          onClick={() => handleStartEditMatch(m)}
                          title={
                            locked
                              ? 'Solo se pueden editar partidos PROGRAMADO que aún no han iniciado'
                              : 'Editar partido'
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 px-2 py-1 text-[11px] font-bold text-slate-200 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <Pencil className="h-3 w-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={busy || locked}
                          onClick={() =>
                            setConfirmDeleteMatchId(isConfirmingDelete ? null : m.id)
                          }
                          title={
                            locked
                              ? 'Solo se pueden eliminar partidos PROGRAMADO que aún no han iniciado'
                              : 'Eliminar partido'
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 px-2 py-1 text-[11px] font-bold text-rose-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="h-3 w-3" />
                          Eliminar
                        </button>
                      </div>
                    </div>

                    {isConfirmingDelete && !locked && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/45 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-100">
                        <span>¿Confirmas eliminar este partido programado?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteMatch(m)}
                            className="rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-black text-white cursor-pointer"
                          >
                            Sí, eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMatchId(null)}
                            className="rounded-lg border border-slate-600 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* 4. ACTAS */}
      {subTab === 'actas' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-black text-white">Actas Firmadas y Veeduría Arbitral ({actas.length})</h3>
          {actas.length === 0 ? (
            <p className="text-xs text-slate-400">Aún no hay actas cerradas en el backend.</p>
          ) : (
            <div className="space-y-3">
              {actas.map((a) => (
                <div key={a.matchId} className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-white">
                      {a.localTeamNombre} {a.golesLocal} - {a.golesVisitante} {a.visitorTeamNombre}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">{a.acta.hashActa}</span>
                  </div>
                  <p className="text-slate-400">
                    {a.venueNombre} · Árbitro Central:{' '}
                    <strong className="text-slate-200">
                      {a.acta.firmanteArbitro || a.arbitroNombre}
                    </strong>
                    {a.acta.firmantePlanillero ? (
                      <>
                        {' · '}Planillero / Mesa:{' '}
                        <strong className="text-slate-200">{a.acta.firmantePlanillero}</strong>
                      </>
                    ) : null}
                  </p>
                  <p className="text-slate-400">
                    Veeduría arbitral: Puntualidad {a.acta.arbitroPuntualidad}/5 · Imparcialidad{' '}
                    {a.acta.arbitroImparcialidad}/5 · Trato {a.acta.arbitroTratoPedagogico}/5
                    {a.acta.firmanteDelegadoLocal || a.acta.firmanteDelegadoVisitante
                      ? ` · Delegados: ${a.acta.firmanteDelegadoLocal || '—'} / ${
                          a.acta.firmanteDelegadoVisitante || '—'
                        }`
                      : ''}
                  </p>
                  <p className="text-slate-300 italic">
                    {a.acta.observacionesArbitro
                      ? `"${a.acta.observacionesArbitro}"`
                      : 'Sin observaciones adicionales.'}
                  </p>
                  {(a.acta.firmaPlanilleroDataUrl || a.acta.firmaDataUrl) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                      {a.acta.firmaPlanilleroDataUrl && (
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Firma Planillero / Mesa ({a.acta.firmantePlanillero || 'Mesa de Control'})
                          </span>
                          <div
                            className="rounded-lg border border-slate-300 p-2 flex items-center justify-center"
                            style={{ backgroundColor: '#ffffff' }}
                          >
                            <img
                              src={a.acta.firmaPlanilleroDataUrl}
                              alt={`Firma planillero ${a.acta.firmantePlanillero || ''}`}
                              className="max-h-16 object-contain"
                            />
                          </div>
                        </div>
                      )}
                      {a.acta.firmaDataUrl && (
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Firma Árbitro Central ({a.acta.firmanteArbitro || a.arbitroNombre})
                          </span>
                          <div
                            className="rounded-lg border border-slate-300 p-2 flex items-center justify-center"
                            style={{ backgroundColor: '#ffffff' }}
                          >
                            <img
                              src={a.acta.firmaDataUrl}
                              alt={`Firma árbitro ${a.acta.firmanteArbitro || a.arbitroNombre}`}
                              className="max-h-16 object-contain"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. EXPORTACIÓN Y PURGA CLÁUSULA 11 */}
      {subTab === 'cierre' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-black text-white">Interoperabilidad y Exportación (Informe Final)</h3>
            <p className="text-xs text-slate-300">
              Descarga las tablas de posiciones, goleadores, trazabilidad arbitral y actas en formatos abiertos compatibles con las hojas de cálculo del IMER y Datos Abiertos.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Descargar CSV
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-4 py-2.5 text-xs font-black text-sky-200 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Descargar JSON
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-5 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-black text-rose-300">
              <ShieldAlert className="h-4 w-4" />
              Cierre del Piloto — Purga de Datos Personales (Cláusula 11ª)
            </h3>
            <p className="text-xs text-rose-100/80">
              Al finalizar el piloto, elimina los datos personales de participantes, actas y tableros almacenados en Firestore conforme a la Cláusula Undécima del Acuerdo. Esta acción es irreversible.
            </p>
            <input
              type="text"
              value={purgeConfirmText}
              onChange={(e) => setPurgeConfirmText(e.target.value)}
              placeholder='Escribe "PURGAR" para habilitar'
              className="w-full rounded-xl border border-rose-500/40 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
            />
            <button
              type="button"
              disabled={busy || purgeConfirmText.trim().toUpperCase() !== 'PURGAR'}
              onClick={handlePurge}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 px-4 py-2.5 text-xs font-black text-white cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              Purgar Datos Personales del Piloto
            </button>
          </div>
        </div>
      )}

      <VenueMapPickerModal
        isOpen={mapPickerOpen}
        initialLat={
          venueLat.trim() !== '' && Number.isFinite(parseFloat(venueLat))
            ? parseFloat(venueLat)
            : undefined
        }
        initialLng={
          venueLng.trim() !== '' && Number.isFinite(parseFloat(venueLng))
            ? parseFloat(venueLng)
            : undefined
        }
        initialName={venueName}
        initialAddress={venueAddress}
        onClose={() => setMapPickerOpen(false)}
        onConfirm={handleVenueMapConfirm}
      />

      {editingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="my-6 w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
            <div className="imer-solid-dark flex items-center justify-between bg-[#16325C] px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-[#EFC526]" />
                <h3 className="text-sm font-black text-white">
                  Editar Deportista y Asociación de Equipo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlayer(null)}
                className="rounded-lg bg-black/25 p-1 text-white cursor-pointer"
                aria-label="Cerrar modal de edición"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSavePlayerEdit}
              className="p-5 space-y-4 text-xs max-h-[85vh] overflow-y-auto"
            >
              {editPlayerError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                  <span>{editPlayerError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
                <input
                  ref={editPhotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleEditPhotoChange}
                />
                <div className="flex items-center gap-3 min-w-0">
                  {editPlayerFotoDataUrl ? (
                    <img
                      src={editPlayerFotoDataUrl}
                      alt={`${editPlayerNombres} ${editPlayerApellidos}`}
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover border-2 border-[#EFC526]/70"
                    />
                  ) : (
                    <div className="imer-solid-dark flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-slate-700 bg-[#16325C] text-lg font-black text-white">
                      {`${(editPlayerNombres || '?')[0] || ''}${
                        (editPlayerApellidos || '')[0] || ''
                      }`.toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">Fotografía del Carné QR</p>
                    <p className="text-[11px] text-slate-400">
                      {editPlayerFotoDataUrl
                        ? 'Foto retrato activa en el carné'
                        : 'Sin fotografía (se muestran iniciales)'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditPhotoCameraOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325C] hover:bg-blue-900 px-3 py-1.5 text-[11px] font-black text-white cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#EFC526]" />
                    Tomar foto
                  </button>
                  <button
                    type="button"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-[#EFC526] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5 text-sky-400" />
                    Subir archivo
                  </button>
                  {editPlayerFotoDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditPlayerFotoDataUrl('');
                        setEditPlayerFotoChanged(true);
                        if (editPhotoInputRef.current) editPhotoInputRef.current.value = '';
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Quitar foto
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Nombres *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPlayerNombres}
                    onChange={(e) => setEditPlayerNombres(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Apellidos
                  </label>
                  <input
                    type="text"
                    value={editPlayerApellidos}
                    onChange={(e) => setEditPlayerApellidos(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Tipo Documento
                  </label>
                  <select
                    value={editPlayerTipoDoc}
                    onChange={(e) => setEditPlayerTipoDoc(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    {['TI', 'RC', 'CC', 'PPT', 'CE'].map((docType) => (
                      <option key={docType} value={docType}>
                        {docType}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Número Documento *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPlayerNumDoc}
                    onChange={(e) => setEditPlayerNumDoc(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Fecha Nacimiento (AAAA-MM-DD)
                  </label>
                  <input
                    type="date"
                    value={editPlayerFechaNac}
                    onChange={(e) => setEditPlayerFechaNac(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Sexo (según documento)
                  </label>
                  <select
                    value={editPlayerSexo}
                    onChange={(e) =>
                      setEditPlayerSexo(e.target.value as '' | 'M' | 'F' | 'NB')
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="">Sin especificar</option>
                    <option value="F">Femenino (F)</option>
                    <option value="M">Masculino (M)</option>
                    <option value="NB">No binario (NB)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-400">
                      Equipo / Club Asociado ({effectiveEditCategoria}) *
                    </label>
                    <select
                      value={isEditCategoryValid ? editPlayerClubId : ''}
                      onChange={(e) => setEditPlayerClubId(e.target.value)}
                      disabled={compatibleEditTeams.length === 0}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {!isEditCategoryValid && (
                        <option value="" disabled>
                          {compatibleEditTeams.length === 0
                            ? `Sin equipos en ${effectiveEditCategoria}`
                            : `Selecciona un equipo de ${effectiveEditCategoria}...`}
                        </option>
                      )}
                      {compatibleEditTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre} ({t.categoriaId}) — {t.barrio}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-400">
                      Categoría IMER (automática por edad)
                    </label>
                    <div
                      className={`w-full rounded-xl border px-3 py-2 text-xs font-black ${
                        isEditBirthOutOfRange
                          ? 'border-rose-500/50 bg-rose-950/40 text-rose-200'
                          : 'border-slate-700 bg-slate-900 text-sky-300'
                      }`}
                    >
                      {isEditBirthOutOfRange
                        ? `FUERA DE RANGO (${derivedFromBirthDate?.age ?? '?'} años · 5-18 años)`
                        : `${effectiveEditCategoria}${
                            derivedFromBirthDate ? ` (${derivedFromBirthDate.age} años)` : ''
                          }`}
                    </div>
                  </div>
                </div>

                {isEditBirthOutOfRange ? (
                  <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-semibold text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    <span>
                      La fecha de nacimiento está fuera del rango permitido en el Torneo IMER (5 a 18 años).
                    </span>
                  </div>
                ) : !isEditCategoryValid ? (
                  <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-semibold text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    <span>
                      {compatibleEditTeams.length === 0 ? (
                        <>
                          No existe ningún equipo registrado en categoría{' '}
                          <strong>{effectiveEditCategoria}</strong>. Crea uno en la pestaña Equipos antes de guardar.
                        </>
                      ) : selectedEditTeam ? (
                        <>
                          Regla de categoría IMER: el deportista pertenece a categoría{' '}
                          <strong>{effectiveEditCategoria}</strong> y no puede asociarse al equipo{' '}
                          <strong>
                            {selectedEditTeam.nombre} ({selectedEditTeam.categoriaId})
                          </strong>
                          . Selecciona un equipo de <strong>{effectiveEditCategoria}</strong>.
                        </>
                      ) : (
                        <>
                          Debes seleccionar un equipo habilitado en categoría{' '}
                          <strong>{effectiveEditCategoria}</strong>.
                        </>
                      )}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Dorsal (1-99) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    step={1}
                    required
                    placeholder="Ej. 7"
                    value={editPlayerDorsal}
                    onChange={(e) => setEditPlayerDorsal(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Posición
                  </label>
                  <select
                    value={editPlayerPosicion}
                    onChange={(e) => setEditPlayerPosicion(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="">Sin definir (opcional)</option>
                    {PLAYER_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                    {isCustomLegacyPos && (
                      <option value={editPlayerPosicion}>{editPlayerPosicion}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    EPS Entidad
                  </label>
                  <input
                    type="text"
                    value={editPlayerEpsEntidad}
                    onChange={(e) => setEditPlayerEpsEntidad(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Estado EPS
                  </label>
                  <select
                    value={editPlayerEpsEstado}
                    onChange={(e) => setEditPlayerEpsEstado(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="ACTIVO">ACTIVO</option>
                    <option value="SUSPENDIDO">SUSPENDIDO</option>
                    <option value="NO_REGISTRA">NO_REGISTRA</option>
                  </select>
                </div>
              </div>

              {selectedEditTeam && editOccupiedDorsals.length > 0 && (
                <p className="text-[11px] text-slate-400">
                  Dorsales ya asignados en {selectedEditTeam.nombre} ({selectedEditTeam.categoriaId}):{' '}
                  <span className="font-mono font-bold text-slate-200">
                    {editOccupiedDorsals.map((n) => `#${n}`).join(', ')}
                  </span>
                </p>
              )}

              {editDorsalConflict && (
                <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>
                    El dorsal #{parsedEditDorsal} ya está ocupado por {editDorsalConflict.nombres}{' '}
                    {editDorsalConflict.apellidos} en este equipo. Elige otro dorsal.
                  </span>
                </div>
              )}

              {!isEditDorsalValid && (
                <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>El dorsal es obligatorio y debe ser un número entero entre 1 y 99.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Documento Acudiente / Titular
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={editPlayerAcudienteTipoDoc}
                      onChange={(e) => setEditPlayerAcudienteTipoDoc(e.target.value)}
                      className="w-20 rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"
                    >
                      {['CC', 'CE', 'PPT', 'TI'].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Ej. 70555888"
                      value={editPlayerAcudienteNumDoc}
                      onChange={(e) => setEditPlayerAcudienteNumDoc(e.target.value)}
                      className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Nombre Acudiente / Titular
                  </label>
                  <input
                    type="text"
                    value={editPlayerAcudienteNombre}
                    onChange={(e) => setEditPlayerAcudienteNombre(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Teléfono / WhatsApp Acudiente *
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    placeholder="Ej. 3001234567 o 573001234567"
                    value={editPlayerAcudienteTelefono}
                    onChange={(e) => setEditPlayerAcudienteTelefono(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {editingPlayer && (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-emerald-300 flex items-center gap-1.5">
                      <Shield className="h-3.5 w-3.5 text-emerald-400" />
                      Constancia Ley 1581 (Habeas Data)
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                      {editingPlayer.habeasDataMetodo || 'REGISTRO_DIGITAL'}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    Aceptado por: <strong className="text-white">{editingPlayer.habeasDataAcceptedBy || editingPlayer.acudienteNombre}</strong>
                    {editingPlayer.habeasDataAcceptedAtISO ? ` · ${editingPlayer.habeasDataAcceptedAtISO}` : ''}
                  </p>
                  {editingPlayer.habeasDataWhatsappConfirmedAtISO && (
                    <p className="text-emerald-300 font-semibold">
                      ✅ Confirmado por WhatsApp (
                      {editingPlayer.habeasDataWhatsappPhone &&
                      /^\d{10,15}$/.test(editingPlayer.habeasDataWhatsappPhone.trim())
                        ? `+${editingPlayer.habeasDataWhatsappPhone.trim()}`
                        : `ID ${editingPlayer.habeasDataWhatsappPhone || 'WhatsApp'}`}
                      ) · ID Meta:{' '}
                      <span className="font-mono">{editingPlayer.habeasDataWhatsappMessageId || 'OK'}</span>
                    </p>
                  )}
                  {editingPlayer.habeasDataFirmaDataUrl && (
                    <div
                      className="inline-flex rounded-lg border border-slate-300 p-1.5"
                      style={{ backgroundColor: '#ffffff' }}
                    >
                      <img
                        src={editingPlayer.habeasDataFirmaDataUrl}
                        alt="Firma manuscrita de autorización Ley 1581"
                        className="h-14 w-auto object-contain"
                      />
                    </div>
                  )}
                  {editingPlayer.habeasDataFirmaHash && (
                    <p className="font-mono text-[10px] text-slate-400 truncate">
                      Sello SHA-256: {editingPlayer.habeasDataFirmaHash}
                    </p>
                  )}
                </div>
              )}

              {!isEditPhoneValid && (
                <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>
                    Ingresa un teléfono / WhatsApp válido del acudiente (10 a 15 dígitos).
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Estado Deportivo
                  </label>
                  <select
                    value={editPlayerEstado}
                    onChange={(e) =>
                      setEditPlayerEstado(
                        e.target.value as 'HABILITADO' | 'SANCIONADO' | 'INHABILITADO'
                      )
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="HABILITADO">HABILITADO</option>
                    <option value="SANCIONADO">SANCIONADO</option>
                    <option value="INHABILITADO">INHABILITADO</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-400">
                    Motivo del Estado
                  </label>
                  <input
                    type="text"
                    value={editPlayerMotivo}
                    onChange={(e) => setEditPlayerMotivo(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingPlayer(null)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:border-slate-500 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    Boolean(editDorsalConflict) ||
                    !isEditCategoryValid ||
                    !isEditDorsalValid ||
                    !isEditPhoneValid ||
                    isEditBirthOutOfRange
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-xs font-black text-white cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={editPhotoCameraOpen}
        mode="PORTRAIT"
        onClose={() => setEditPhotoCameraOpen(false)}
        onConfirm={handleEditPhotoCameraConfirm}
      />
    </div>
  );
};
