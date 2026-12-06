import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { COLOR_EMPRESA_DEFAULT_ID } from '../../../shared/constants/paleta-colores';
import type {
  ActualizarEmpresaInput,
  CambiarEstadoEmpresaInput,
  CrearEmpresaInput,
  EmpresaDTO,
  EstadoEmpresasDTO,
  SeleccionarEmpresaInput
} from '../../../shared/types/empresas.types';
import { DomainError } from '../../core/errors';
import {
  closeDb,
  getDb,
  switchDatabaseToActiveCompany,
  type AppDatabase
} from '../../db/connection';
import {
  getActiveCompanyId,
  getCompanyDir,
  getRootUserDataDir,
  setActiveCompanyId
} from '../../db/paths';

interface RegistryFile {
  version: 1;
  empresaActivaId: string | null;
  empresas: EmpresaDTO[];
}

function getRegistryPath(): string {
  return path.join(getRootUserDataDir(), 'empresas.json');
}

function slugifyNombre(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'empresa';
}

function generarIdUnico(nombre: string, existentes: EmpresaDTO[]): string {
  const base = slugifyNombre(nombre);
  const ids = new Set(existentes.map((e) => e.id));
  if (!ids.has(base)) {
    return base;
  }
  let suffix = 2;
  while (ids.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function readRegistry(): RegistryFile | null {
  const regPath = getRegistryPath();
  if (!fs.existsSync(regPath)) {
    return null;
  }
  const raw = fs.readFileSync(regPath, 'utf-8');
  return JSON.parse(raw) as RegistryFile;
}

function writeRegistry(reg: RegistryFile): void {
  const regPath = getRegistryPath();
  const dir = path.dirname(regPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${regPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(reg, null, 2), 'utf-8');
  fs.renameSync(tmpPath, regPath);
}

function copyOrMoveDir(src: string, dest: string): void {
  if (!fs.existsSync(src)) {
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    fs.renameSync(src, dest);
  } catch {
    fs.cpSync(src, dest, { recursive: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
}

function leerPerfilLegacy(legacyDbPath: string): { nombre: string; nit: string | null } {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(legacyDbPath, { readOnly: true });
    const row = db
      .prepare('SELECT empresa_nombre, empresa_nit FROM configuracion WHERE id = 1')
      .get() as { empresa_nombre?: string; empresa_nit?: string | null } | undefined;
    return {
      nombre: row?.empresa_nombre?.trim() || 'Mi Empresa',
      nit: row?.empresa_nit?.trim() || null
    };
  } catch {
    return { nombre: 'Mi Empresa', nit: null };
  } finally {
    try {
      db?.close();
    } catch {
      // Ignorar
    }
  }
}

function asegurarRegistroInicial(): RegistryFile {
  const existente = readRegistry();
  if (existente) {
    if (existente.empresas.length === 0) {
      return {
        version: 1,
        empresaActivaId: null,
        empresas: []
      };
    }
    // Asegurar que empresaActivaId apunte a una empresa activa existente
    const activa = existente.empresas.find(
      (e) => e.id === existente.empresaActivaId && e.activa
    );
    if (!activa) {
      const primeraActiva =
        existente.empresas.find((e) => e.activa) ?? existente.empresas[0];
      primeraActiva.activa = true;
      existente.empresaActivaId = primeraActiva.id;
      writeRegistry(existente);
    }
    return existente;
  }

  const rootDir = getRootUserDataDir();
  const legacyDbPath = path.join(rootDir, 'data', 'inventario.db');

  // Migración automática sin pérdida solo si ya existía una BD legacy en la raíz de userData
  if (fs.existsSync(legacyDbPath)) {
    const defaultId = 'empresa-principal';
    const companyDir = getCompanyDir(defaultId);
    closeDb();
    const perfil = leerPerfilLegacy(legacyDbPath);

    fs.mkdirSync(companyDir, { recursive: true });
    copyOrMoveDir(path.join(rootDir, 'data'), path.join(companyDir, 'data'));
    copyOrMoveDir(path.join(rootDir, 'media'), path.join(companyDir, 'media'));
    copyOrMoveDir(path.join(rootDir, 'backups'), path.join(companyDir, 'backups'));

    const empresaPrincipal: EmpresaDTO = {
      id: defaultId,
      nombre: perfil.nombre,
      nit: perfil.nit,
      colorId: COLOR_EMPRESA_DEFAULT_ID,
      activa: true,
      creadaEn: new Date().toISOString()
    };

    const registry: RegistryFile = {
      version: 1,
      empresaActivaId: defaultId,
      empresas: [empresaPrincipal]
    };
    writeRegistry(registry);
    return registry;
  }

  // Instalación limpia sin empresas: esperar a que el usuario cree la primera
  const emptyRegistry: RegistryFile = {
    version: 1,
    empresaActivaId: null,
    empresas: []
  };
  writeRegistry(emptyRegistry);
  return emptyRegistry;
}

/**
 * Inicializa el gestor multi-empresa al arrancar la aplicación,
 * migra datos previos si existen y abre la base SQLite de la empresa activa (si existe).
 */
export function initEmpresas(): EstadoEmpresasDTO {
  const reg = asegurarRegistroInicial();
  if (reg.empresaActivaId) {
    setActiveCompanyId(reg.empresaActivaId);
    switchDatabaseToActiveCompany();
  } else {
    setActiveCompanyId(null);
    closeDb();
  }
  return {
    empresaActivaId: reg.empresaActivaId,
    empresas: reg.empresas
  };
}

export function listarEmpresas(): EstadoEmpresasDTO {
  const reg = asegurarRegistroInicial();
  return {
    empresaActivaId: reg.empresaActivaId,
    empresas: reg.empresas
  };
}

function sincronizarConfiguracionEnDb(
  db: AppDatabase,
  nombre: string,
  nit: string | null
): void {
  db.prepare(
    'UPDATE configuracion SET empresa_nombre = ?, empresa_nit = ? WHERE id = 1'
  ).run(nombre, nit);
}

export function crearEmpresa(
  input: CrearEmpresaInput
): { empresa: EmpresaDTO; estado: EstadoEmpresasDTO } {
  const reg = asegurarRegistroInicial();
  const nombreLimpio = input.nombre.trim();
  const nitLimpio = input.nit?.trim() || null;

  const duplicada = reg.empresas.find(
    (e) => e.nombre.toLowerCase() === nombreLimpio.toLowerCase()
  );
  if (duplicada) {
    throw new DomainError(
      'DUPLICADO',
      `Ya existe una empresa registrada con el nombre "${nombreLimpio}".`,
      [{ campo: 'nombre', mensaje: 'Ya existe una empresa con este nombre.' }]
    );
  }

  const nueva: EmpresaDTO = {
    id: generarIdUnico(nombreLimpio, reg.empresas),
    nombre: nombreLimpio,
    nit: nitLimpio,
    colorId: input.colorId,
    activa: true,
    creadaEn: new Date().toISOString()
  };

  reg.empresas.push(nueva);

  const seleccionar = input.seleccionarAlCrear !== false || !reg.empresaActivaId;
  const anteriorId = reg.empresaActivaId;

  // Inicializar inmediatamente la base SQLite aislada de la nueva empresa con su nombre y NIT
  setActiveCompanyId(nueva.id);
  const nuevaDb = switchDatabaseToActiveCompany();
  sincronizarConfiguracionEnDb(nuevaDb, nueva.nombre, nueva.nit);

  if (seleccionar || !anteriorId) {
    reg.empresaActivaId = nueva.id;
  } else {
    setActiveCompanyId(anteriorId);
    switchDatabaseToActiveCompany();
  }

  writeRegistry(reg);

  return {
    empresa: nueva,
    estado: {
      empresaActivaId: reg.empresaActivaId,
      empresas: reg.empresas
    }
  };
}

export function actualizarEmpresa(
  input: ActualizarEmpresaInput
): { empresa: EmpresaDTO; estado: EstadoEmpresasDTO } {
  const reg = asegurarRegistroInicial();
  const empresa = reg.empresas.find((e) => e.id === input.id);
  if (!empresa) {
    throw new DomainError('NO_ENCONTRADO', 'La empresa seleccionada no existe.');
  }

  const nombreLimpio = input.nombre.trim();
  const nitLimpio = input.nit?.trim() || null;

  const duplicada = reg.empresas.find(
    (e) => e.id !== input.id && e.nombre.toLowerCase() === nombreLimpio.toLowerCase()
  );
  if (duplicada) {
    throw new DomainError(
      'DUPLICADO',
      `Ya existe otra empresa con el nombre "${nombreLimpio}".`,
      [{ campo: 'nombre', mensaje: 'Ya existe otra empresa con este nombre.' }]
    );
  }

  empresa.nombre = nombreLimpio;
  empresa.nit = nitLimpio;
  empresa.colorId = input.colorId;
  writeRegistry(reg);

  // Si es la empresa activa, sincronizar su tabla configuracion en SQLite
  if (reg.empresaActivaId === empresa.id && getActiveCompanyId() === empresa.id) {
    sincronizarConfiguracionEnDb(getDb(), empresa.nombre, empresa.nit);
  }

  return {
    empresa,
    estado: {
      empresaActivaId: reg.empresaActivaId,
      empresas: reg.empresas
    }
  };
}

export function seleccionarEmpresa(input: SeleccionarEmpresaInput): EstadoEmpresasDTO {
  const reg = asegurarRegistroInicial();
  const destino = reg.empresas.find((e) => e.id === input.id);
  if (!destino) {
    throw new DomainError('NO_ENCONTRADO', 'La empresa seleccionada no existe.');
  }
  if (!destino.activa) {
    throw new DomainError(
      'ESTADO_INVALIDO',
      'No puede seleccionar una empresa archivada. Reactívela primero.'
    );
  }

  reg.empresaActivaId = destino.id;
  writeRegistry(reg);

  setActiveCompanyId(destino.id);
  switchDatabaseToActiveCompany();

  return {
    empresaActivaId: reg.empresaActivaId,
    empresas: reg.empresas
  };
}

export function cambiarEstadoEmpresa(input: CambiarEstadoEmpresaInput): EstadoEmpresasDTO {
  const reg = asegurarRegistroInicial();
  const empresa = reg.empresas.find((e) => e.id === input.id);
  if (!empresa) {
    throw new DomainError('NO_ENCONTRADO', 'La empresa seleccionada no existe.');
  }

  if (!input.activa) {
    const activas = reg.empresas.filter((e) => e.activa);
    if (activas.length <= 1 && empresa.activa) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        'Debe existir al menos una empresa activa en el sistema.'
      );
    }
  }

  empresa.activa = input.activa;

  // Si se archivó la empresa actualmente seleccionada, cambiar automáticamente a otra activa
  if (!empresa.activa && reg.empresaActivaId === empresa.id) {
    const siguiente = reg.empresas.find((e) => e.activa && e.id !== empresa.id);
    if (siguiente) {
      reg.empresaActivaId = siguiente.id;
      setActiveCompanyId(siguiente.id);
      switchDatabaseToActiveCompany();
    }
  }

  writeRegistry(reg);

  return {
    empresaActivaId: reg.empresaActivaId,
    empresas: reg.empresas
  };
}

/**
 * Sincroniza el registro multi-empresa cuando el usuario cambia el nombre o NIT
 * desde el Módulo 7 (Configuración -> Perfil de Empresa).
 */
export function sincronizarPerfilEmpresaActiva(nombre: string, nit: string | null): void {
  const activeId = getActiveCompanyId();
  if (!activeId) {
    return;
  }
  const reg = readRegistry();
  if (!reg) {
    return;
  }
  const empresa = reg.empresas.find((e) => e.id === activeId);
  if (!empresa) {
    return;
  }
  empresa.nombre = nombre.trim() || empresa.nombre;
  empresa.nit = nit?.trim() || null;
  writeRegistry(reg);
}
