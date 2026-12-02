/** Mi jardín: estadísticas de solo lectura, sin duplicar ingresos. */
function FLORA_jardinConsultar(desde,hasta){
  FLORA_finFecha_(desde); FLORA_finFecha_(hasta);
  if(desde>hasta)throw new Error('Revisá las fechas');
  var libro=FLORA_productosPrivadosLibro_();
  function filas(h,n){return h.getLastRow()>1?h.getRange(2,1,h.getLastRow()-1,n).getValues():[];}
  var resultado=FLORA_jardinCalcular_(filas(libro.getSheetByName('PRODUCTOS'),9),filas(FLORA_ventasHoja_(),14),filas(FLORA_finHoja_(),16),desde,hasta);
  resultado.disponible=FLORA_saldoConsultar(hasta);return resultado;
}
function FLORA_jardinCalcular_(catalogo,ventas,finanzas,desde,hasta){
  var productos=new Map(),clientes=new Map(),gastos=new Map(),ordenes=new Map();
  var ingresos=0,compras=0,egresos=0,retiros=0,total=0,unidades=0,pendientes=0,cobros=new Set();
  function fecha(v){return FLORA_finFechaDisplay_(v).slice(0,10);}
  function dentro(v){var f=fecha(v);return f>=desde&&f<=hasta;}
  function num(v){var n=Number(v);return Number.isFinite(n)?n:0;}
  catalogo.forEach(function(r){if(r[0]&&String(r[8]).trim().toUpperCase()==='SI')productos.set(String(r[0]),{id:String(r[0]),nombre:String(r[1]),tipo:String(r[2]),cantidad:0,importe:0});});
  finanzas.forEach(function(r){
    if(!r[0]||String(r[8])!=='CONFIRMADO')return;
    if(r[2]==='INGRESO'&&r[9]==='VENTA_FLORA')cobros.add(String(r[10]));
    if(!dentro(r[1]))return;
    var n=num(r[5]);
    if(r[2]==='INGRESO')ingresos+=n;
    if(r[2]==='RETIRO')retiros+=n;
    if(r[2]==='COMPRA'||r[2]==='GASTO'){
      if(r[2]==='COMPRA')compras+=n;else egresos+=n;
      var k=String(r[3]||'Sin categoría'),g=gastos.get(k)||{nombre:k,cantidad:0,importe:0};g.cantidad++;g.importe+=n;gastos.set(k,g);
    }
  });
  var todos=new Map(catalogo.filter(function(r){return r[0];}).map(function(r){return [String(r[0]),r];}));
  ventas.forEach(function(r){
    if(!r[0]||!dentro(r[1]))return;
    var id=String(r[3]),v=productos.get(id),p=todos.get(id),q=num(r[4]),n=num(r[5]),key=String(r[0]);
    if(!v){v={id:id,nombre:p?String(p[1]):id,tipo:p?String(p[2]):'DESCONOCIDO',cantidad:0,importe:0};productos.set(id,v);}
    v.cantidad+=q;v.importe+=n;total+=n;unidades+=q;
    var nombre=String(r[10]||'').trim()||'Sin identificar',ck=nombre.toLocaleLowerCase('es-AR').replace(/\s+/g,' '),c=clientes.get(ck)||{nombre:nombre,cantidad:0,importe:0,ventas:0};
    c.cantidad+=q;c.importe+=n;
    if(!ordenes.has(key)){c.ventas++;ordenes.set(key,{importe:0,id:key});}
    ordenes.get(key).importe+=n;clientes.set(ck,c);
  });
  ordenes.forEach(function(o){if(o.importe>0&&!cobros.has(o.id))pendientes++;});
  var ranking=Array.from(productos.values()).sort(function(a,b){return b.importe-a.importe||a.nombre.localeCompare(b.nombre);});
  var fisicos=ranking.filter(function(p){return p.tipo!=='SERVICIO';}),servicios=ranking.filter(function(p){return p.tipo==='SERVICIO';});
  var base=fisicos.reduce(function(s,p){return s+p.importe;},0),acum=0,concentran=0;
  if(base>0)fisicos.forEach(function(p){if(acum<base*0.8&&p.importe>0){acum+=p.importe;concentran++;}});
  return {desde:desde,hasta:hasta,ingresos:ingresos,compras:compras,gastos:egresos,retiros:retiros,flujo:ingresos-compras-egresos-retiros,ventas:ordenes.size,totalVentas:total,ticket:ordenes.size?total/ordenes.size:0,pendientes:pendientes,productos:fisicos,servicios:servicios,clientes:Array.from(clientes.values()),categorias:Array.from(gastos.values()),pareto:{total:fisicos.length,cantidad:concentran,porcentaje:fisicos.length?concentran/fisicos.length*100:0,participacion:base>0?acum/base*100:0}};
}
