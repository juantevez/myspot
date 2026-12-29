// Listas de reproducción. Funciones puras: reciben las listas y devuelven otras nuevas.
export const limpiarNombre = (t) => String(t ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
/** Descarta lo que no tenga forma de lista (localStorage puede traer cualquier cosa). */
export const validar = (xs) => (Array.isArray(xs) ? xs : []).filter((l) => l?.id && l.nombre && Array.isArray(l.pistas));
export const crear = (listas, id, nombre, pistas = []) => [...listas, { id, nombre: limpiarNombre(nombre), pistas: [...new Set(pistas)] }];
const cambiar = (listas, id, fn) => listas.map((l) => (l.id === id ? { ...l, ...fn(l) } : l));
export const renombrar = (listas, id, nombre) => (limpiarNombre(nombre) ? cambiar(listas, id, () => ({ nombre: limpiarNombre(nombre) })) : listas);
export const borrar = (listas, id) => listas.filter((l) => l.id !== id);
/** Suma al final, sin repetir temas. */
export const sumar = (listas, id, pistas) => cambiar(listas, id, (l) => ({ pistas: [...new Set([...l.pistas, ...pistas])] }));
export const quitar = (listas, id, pista) => cambiar(listas, id, (l) => ({ pistas: l.pistas.filter((p) => p !== pista) }));
/** Intercambia dos temas por id: así no importa si en el medio hay alguno que ya no está en el catálogo. */
export const intercambiar = (listas, id, a, b) => cambiar(listas, id, (l) => ({ pistas: l.pistas.map((p) => (p === a ? b : p === b ? a : p)) }));
