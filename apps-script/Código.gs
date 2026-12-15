/** Flora OS: vista privada y de solo lectura, vinculada a FLORA_OS_DB. */
function doGet(e) {
  var modulo = e && e.parameter ? String(e.parameter.modulo || '') : '';
  if (modulo === 'stock' || modulo === 'catalogo') { FLORA_productosPrivadosLibro_(); var t=HtmlService.createTemplateFromFile('FloraComercial');t.appUrl=ScriptApp.getService().getUrl();t.modoComercial=modulo;return t.evaluate().setTitle(modulo==='stock'?'Mi stock · Flora':'Mis productos · Flora'); }
  if (modulo === 'pendientes') { FLORA_productosPrivadosLibro_(); return FLORA_renderPrivado_('FloraPendientes','Mis pendientes · Flora OS'); }
  if (modulo === 'reservas') { FLORA_productosPrivadosLibro_(); return FLORA_renderPrivado_('FloraReservas','Mis reservas · Flora OS'); }
  if (modulo === 'clientes') { FLORA_productosPrivadosLibro_(); return FLORA_renderPrivado_('FloraClientes','Mis vínculos · Flora OS'); }
  if (modulo === 'finanzas') { FLORA_finLibro_(); return FLORA_renderPrivado_('FloraFinanzasPrivado','Mis finanzas · Flora OS'); }
  if (modulo === 'agenda') { FLORA_agendaValidarAcceso_(); return FLORA_renderPrivado_('FloraAgenda','Agenda · Flora OS').setTitle('Agenda · Flora OS'); }
  if (modulo === 'ventas') { FLORA_ventasValidarAcceso_(); return FLORA_renderPrivado_('FloraVentas','Ventas · Flora OS').setTitle('Ventas · Flora OS'); }
  if (modulo === 'jardin') { FLORA_productosPrivadosLibro_(); return FLORA_renderPrivado_('FloraJardin','Mi jardín · Flora OS'); }
  return FLORA_renderPrivado_('FloraProductosPrivado','Mis productos · Flora OS').setTitle('Mis productos · Flora OS');

}
function FLORA_renderPrivado_(archivo,titulo) {
  var plantilla=HtmlService.createTemplateFromFile(archivo);
  plantilla.appUrl=ScriptApp.getService().getUrl();
  return plantilla.evaluate().setTitle(titulo);
}
function FLORA_productosPrivadosLibro_() {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  if (!libro || libro.getName() !== 'FLORA_OS_DB') throw new Error('La aplicación debe estar vinculada a FLORA_OS_DB');
  var correo = Session.getActiveUser().getEmail();
  if (!correo) throw new Error('Google no pudo identificar tu cuenta. No se muestran recetas.');
  DriveApp.getFileById(libro.getId());
  return libro;
}
function FLORA_productosPrivadosTabla_(libro, nombre, columnas) {
  var hoja = libro.getSheetByName(nombre);
  if (!hoja) throw new Error('Falta la pestaña ' + nombre);
  var filas = hoja.getDataRange().getValues();
  if (!filas.length || columnas.some(function(col,i){return String(filas[0][i]) !== col;})) throw new Error('Encabezados incompatibles: ' + nombre);
  return filas.slice(1).filter(function(f){return f[0] !== '';});
}
function FLORA_productosPrivadosConsultar() {
  var libro = FLORA_productosPrivadosLibro_();
  var productos = FLORA_productosPrivadosTabla_(libro,'PRODUCTOS',['PRODUCTO_ID','NOMBRE','TIPO','VARIANTE','UNIDAD_VENTA','ACTIVO','OBSERVACIONES']);
  var lineas = FLORA_productosPrivadosTabla_(libro,'BORRADOR_RECETAS',['PRODUCTO_ID','INSUMO_ID','INSUMO','CANTIDAD_POR_UNIDAD','UNIDAD','RENDIMIENTO_UNIDADES','ESTADO','OBSERVACIONES']);
  var agrupadas = {};
  lineas.forEach(function(f){
    var id=String(f[0]), cantidad=Number(String(f[3]).replace(',','.'));
    if (!Number.isFinite(cantidad) || cantidad<=0 || String(f[6]) !== 'PENDIENTE') throw new Error('Borrador inválido para ' + id);
    if (!agrupadas[id]) agrupadas[id]=[];
    agrupadas[id].push({nombre:String(f[2]),cantidad:cantidad,unidad:String(f[4]),advertencia:String(f[7]||'')});
  });
  var resultado=productos.map(function(f){return {id:String(f[0]),nombre:String(f[1]),tipo:String(f[2]),variante:String(f[3]||''),estado:'PENDIENTE',ingredientes:agrupadas[String(f[0])]||[],observaciones:String(f[6]||'')};});
  return {productos:resultado,cantidad:resultado.length,modo:'SOLO_LECTURA',advertencia:'Borradores sin aprobar: no usar para fabricar.'};
}