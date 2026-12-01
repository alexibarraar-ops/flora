/** Entrada financiera de ventas, llamada con el bloqueo global ya adquirido. */
function FLORA_finRegistrarVenta_(venta) {
  var fecha=FLORA_finFecha_(venta.fecha), importe=Number(venta.importe), requestId=String(venta.requestId||''), ventaId=String(venta.ventaId||'');
  if (!/^[A-Za-z0-9_-]{12,100}$/.test(requestId)) throw new Error('Identificador financiero inválido');
  if (!/^FLV-[a-f0-9-]{36}$/.test(ventaId)) throw new Error('Referencia de venta inválida');
  if (!Number.isFinite(importe)||importe<0||Math.round(importe*100)!==importe*100) throw new Error('Importe de venta inválido');
  if (importe===0) return {registrado:false,sinCobro:true,duplicado:false};
  var detalle=FLORA_finTexto_('Venta Flora '+ventaId+' · '+Number(venta.cantidadArticulos)+' artículos','Detalle',120);
  var cuenta=FLORA_finTexto_(String(venta.cuenta||''),'Cuenta',60), medio=FLORA_finTexto_(String(venta.medioPago||''),'Medio de pago',40);
  var hoja=FLORA_finHoja_(), n=hoja.getLastRow(), rows=n>1?hoja.getRange(2,1,n-1,16).getValues():[];
  var existentes=rows.filter(function(r){return String(r[11])===requestId;});
  if (existentes.length>1) throw new Error('Hay más de un movimiento financiero con este identificador; no se agregó otro');
  if (existentes.length) {
    var r=existentes[0];
    if (String(r[2])!=='INGRESO'||String(r[9])!=='VENTA_FLORA'||String(r[10])!==ventaId||FLORA_finFechaDisplay_(r[1])!==fecha||Number(r[5])!==importe||String(r[6])!==cuenta||String(r[7])!==medio) throw new Error('El identificador financiero ya corresponde a otro movimiento');
    return {registrado:true,duplicado:true,id:String(r[0])};
  }
  var now=new Date(), marca=Utilities.formatDate(now,'America/Argentina/Buenos_Aires',"yyyy-MM-dd'T'HH:mm:ss"), id='FLF-'+Utilities.getUuid(), correo=Session.getActiveUser().getEmail();
  var observaciones=venta.descuento>0?('Descuento '+venta.descuentoTipo+': $'+Number(venta.descuento).toFixed(2)):'';
  hoja.appendRow([id,fecha,'INGRESO','Otro ingreso',detalle,importe,cuenta,medio,'CONFIRMADO','VENTA_FLORA',ventaId,requestId,marca,correo,observaciones,fecha.slice(0,7)]);
  SpreadsheetApp.flush();
  var ultimo=hoja.getRange(hoja.getLastRow(),1,1,16).getValues()[0];
  if (String(ultimo[0])!==id||String(ultimo[9])!=='VENTA_FLORA'||String(ultimo[10])!==ventaId||String(ultimo[11])!==requestId) throw new Error('No se pudo verificar el ingreso de la venta');
  return {registrado:true,duplicado:false,id:id};
}
