'use strict';
(function(root){
  const tipos=['INGRESO','COMPRA','GASTO'];
  const categorias={
    INGRESO:['Otro ingreso','Aporte al negocio','Reintegro'],
    COMPRA:['Materias primas','Envases y etiquetas','Productos para reventa','Packaging','Otros insumos'],
    GASTO:['Alquiler y servicios','Transporte','Publicidad','Herramientas','Honorarios','Impuestos y comisiones','Otros gastos']
  };
  function validar(m){
    if(!m||!tipos.includes(m.tipo))return 'Elegí el tipo de movimiento.';
    if(typeof m.fecha!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.fecha))return 'Elegí una fecha.';
    const fecha=new Date(m.fecha+'T12:00:00Z');
    if(Number.isNaN(fecha.getTime())||fecha.toISOString().slice(0,10)!==m.fecha)return 'Elegí una fecha válida.';
    if(typeof m.detalle!=='string'||!m.detalle.trim()||m.detalle.length>120)return 'Completá el detalle.';
    if(!categorias[m.tipo].includes(m.categoria))return 'Elegí una categoría.';
    if(typeof m.importe!=='number'||!Number.isFinite(m.importe)||m.importe<=0||m.importe>999999999)return 'Ingresá un importe válido.';
    return '';
  }
  function resumen(movimientos){
    const r={ingresos:0,compras:0,gastos:0,salidas:0,neto:0,cantidad:movimientos.length};
    movimientos.forEach(m=>{if(m.tipo==='INGRESO')r.ingresos+=m.importe;else if(m.tipo==='COMPRA')r.compras+=m.importe;else r.gastos+=m.importe});
    r.salidas=r.compras+r.gastos;r.neto=r.ingresos-r.salidas;return r;
  }
  const api={tipos,categorias,validar,resumen};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(!root.document)return;
  const $=id=>document.getElementById(id),moneda=n=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(n);
  const hoy=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  let movimientos=[];
  function pintarCategorias(){const tipo=$('tipo').value;$('categoria').replaceChildren();categorias[tipo].forEach(c=>{const op=document.createElement('option');op.value=c;op.textContent=c;$('categoria').append(op)})}
  function pintar(){
    const r=resumen(movimientos);$('ingresos').textContent=moneda(r.ingresos);$('salidas').textContent=moneda(r.salidas);$('compras').textContent=moneda(r.compras);$('gastos').textContent=moneda(r.gastos);$('neto').textContent=moneda(r.neto);
    const lista=$('lista');lista.replaceChildren();if(!movimientos.length){const p=document.createElement('p');p.className='muted';p.textContent='Todavía no hay movimientos de ejemplo. Probá con el formulario o cargá una demostración.';lista.append(p);return}
    [...movimientos].reverse().forEach(m=>{const fila=document.createElement('div');fila.className='mov';const iz=document.createElement('div');const nombre=document.createElement('strong');nombre.textContent=m.detalle;const meta=document.createElement('small');meta.textContent=m.fecha+' · '+m.categoria;iz.append(nombre,meta);const monto=document.createElement('b');monto.className=m.tipo==='INGRESO'?'positivo':'negativo';monto.textContent=(m.tipo==='INGRESO'?'+':'−')+moneda(m.importe);fila.append(iz,monto);lista.append(fila)});
  }
  $('fecha').value=hoy();$('tipo').addEventListener('change',pintarCategorias);pintarCategorias();
  $('form').addEventListener('submit',e=>{e.preventDefault();const m={fecha:$('fecha').value,tipo:$('tipo').value,categoria:$('categoria').value,detalle:$('detalle').value.trim(),importe:Number($('importe').value)};
    const error=validar(m);$('error').textContent=error;if(error)return;
    movimientos.push(m);$('detalle').value='';$('importe').value='';$('error').textContent='✓ Movimiento agregado solo a esta demostración (no se guardó en Drive).';pintar();
  });
  $('ejemplo').addEventListener('click',()=>{movimientos=[
    {fecha:hoy(),tipo:'INGRESO',categoria:'Otro ingreso',detalle:'Ingreso de ejemplo',importe:40000},
    {fecha:hoy(),tipo:'COMPRA',categoria:'Materias primas',detalle:'Compra de insumos · ejemplo',importe:12000},
    {fecha:hoy(),tipo:'GASTO',categoria:'Transporte',detalle:'Traslado · ejemplo',importe:3000}
  ];$('error').textContent='Datos ficticios cargados únicamente para probar la pantalla.';pintar()});
  $('limpiar').addEventListener('click',()=>{movimientos=[];$('error').textContent='Demostración vaciada.';pintar()});
  pintar();
})(typeof globalThis==='object'?globalThis:this);
