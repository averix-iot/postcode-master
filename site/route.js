(() => {
'use strict';
const $=id=>document.getElementById(id);
const config=window.AVERIX_ROUTE_CONFIG||{};
const key=typeof config.apiKey==='string'?config.apiKey.trim():'';
const selected={a:null,b:null}, pending={a:null,b:null}, timers={a:null,b:null}, sequence={a:0,b:0};
let routeVersion=0, routeRequest=null, current=null, map=null, layers=null, mapTiles=null;
const status=s=>{$('route-status').textContent=s;};
const km=m=>(m/1000).toLocaleString('en-MY',{minimumFractionDigits:1,maximumFractionDigits:1})+' km';
const duration=s=>{const m=Math.round(s/60);return Math.floor(m/60)+'h '+(m%60)+'m';};
function clearResult(){
 routeVersion++; routeRequest?.abort(); routeRequest=null; current=null;
 $('route-result').hidden=true; $('route-map').hidden=true; $('map-toggle').textContent='Show interactive map';
 if(layers)layers.clearLayers(); if(map&&mapTiles){map.removeLayer(mapTiles);mapTiles=null;}
 $('calculate-route').disabled=!key;
}
async function request(path,params,signal){
 const url=new URL('https://api.geoapify.com/v1/'+path);
 Object.entries({...params,apiKey:key}).forEach(([k,v])=>url.searchParams.set(k,String(v)));
 const res=await fetch(url,{signal,cache:'no-store'});
 if(!res.ok){if(res.status===401||res.status===403)throw Error('API access denied. Check the Geoapify key and allowed origin.');if(res.status===429)throw Error('API usage limit reached. Try again later.');throw Error('Location service returned HTTP '+res.status+'.');}
 return res.json();
}
function postalNote(p){
 if(!p.postcode)return 'No postcode returned; confirm the full address.';
 if(typeof all==='undefined'||!all.length)return 'Government postcode data not loaded.';
 const rows=all.filter(r=>r.postcode===String(p.postcode));
 return rows.length?'Government postcode reference: '+[...new Set(rows.map(r=>r.city+', '+r.state))].join(' / '):'Postcode not found in the government snapshot; verify address.';
}
function choose(side,p){
 sequence[side]++; clearTimeout(timers[side]); pending[side]?.abort();selected[side]=p;
 $(side+'-address').value=p.formatted;
 $(side+'-suggestions').replaceChildren();
 $(side+'-confirmed').textContent='Selected: '+p.formatted+' · '+postalNote(p)+( ['postcode','city','state','county','district','suburb','country'].includes(p.result_type)?' · Approximate area, not a premises pin.':'');
 clearResult();status('');
}
async function suggest(side,full=false){
 const input=$(side+'-address'),list=$(side+'-suggestions'),q=input.value.trim(),version=++sequence[side];
 pending[side]?.abort();list.replaceChildren();if(q.length<4||!key)return;
 const controller=new AbortController();pending[side]=controller;
 const hint=$(side+'-confirmed');hint.textContent='Searching Malaysia…';
 try{
 const data=await request(full?'geocode/search':'geocode/autocomplete',{text:q,filter:'countrycode:my',format:'json',limit:5},controller.signal);
 if(version!==sequence[side])return;
 const results=(Array.isArray(data.results)?data.results:[]).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&typeof p.formatted==='string');
 hint.textContent=results.length?'Select the matching address below.':'No match. Try a full address, city and postcode.';
 for(const p of results){
 const b=document.createElement('button');b.type='button';b.className='address-option';b.textContent=p.formatted;b.addEventListener('click',()=>choose(side,p));list.append(b);
 }
 }catch(e){if(e.name!=='AbortError'&&version===sequence[side])hint.textContent=e.message;}
}
for(const side of ['a','b']){
 const input=$(side+'-address');
 input.addEventListener('input',()=>{selected[side]=null;sequence[side]++;pending[side]?.abort();clearTimeout(timers[side]);$(side+'-suggestions').replaceChildren();$(side+'-confirmed').textContent='';clearResult();status('');if(input.value.trim().length>=4)timers[side]=setTimeout(()=>suggest(side),700);});
 $(side+'-search').addEventListener('click',()=>{clearTimeout(timers[side]);suggest(side,true);});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timers[side]);suggest(side,true);}});
}
$('swap-route').addEventListener('click',()=>{
 const x=selected.a,y=selected.b,ax=$('a-address').value,bx=$('b-address').value;
 for(const side of ['a','b']){sequence[side]++;clearTimeout(timers[side]);pending[side]?.abort();$(side+'-suggestions').replaceChildren();$(side+'-confirmed').textContent='';}
 selected.a=y;selected.b=x;$('a-address').value=bx;$('b-address').value=ax;
 if(y)choose('a',y);if(x)choose('b',x);clearResult();status('');
});
for(const id of ['vehicle-mode','trip-mode'])$(id).addEventListener('change',()=>{clearResult();status('');});
function fuel(){
 if(!current)return;
 const f=$('fuel-efficiency'),p=$('fuel-price');
 if(!f.value||!p.value||!f.checkValidity()||!p.checkValidity()||Number(f.value)<=0||Number(p.value)<0){$('fuel-result').textContent='Enter consumption in litres per 100 km and fuel price to estimate.';return;}
 const litres=current.distance/1000*Number(f.value)/100;
 $('fuel-result').textContent=litres.toFixed(2)+' L · RM '+(litres*Number(p.value)).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
}
for(const id of ['fuel-efficiency','fuel-price'])$(id).addEventListener('input',fuel);
async function calculate(){
 if(!key){status('Distance service is not configured.');return;}
 if(!selected.a||!selected.b){status('Select a confirmed search result for both locations.');return;}
 if(selected.a.lat===selected.b.lat&&selected.a.lon===selected.b.lon){status('Choose two different locations.');return;}
 clearResult();const v=routeVersion,controller=new AbortController();routeRequest=controller;$('calculate-route').disabled=true;status('Calculating road route…');
 const a=selected.a,b=selected.b,mode=$('vehicle-mode').value,round=$('trip-mode').value==='round';
 const points=round?[a,b,a]:[a,b];
 try{
 const geo=await request('routing',{waypoints:points.map(p=>p.lat+','+p.lon).join('|'),mode,units:'metric',format:'geojson'},controller.signal);
 if(v!==routeVersion)return;
 const feature=geo.features?.[0],p=feature?.properties;
 if(!p||!Number.isFinite(p.distance)||p.distance<0||!Number.isFinite(p.time)||p.time<0||!['LineString','MultiLineString'].includes(feature.geometry?.type))throw Error('No usable road route found. Check the selected locations and vehicle profile.');
 if(round&&(!Array.isArray(p.legs)||p.legs.length!==2||!p.legs.every(l=>Number.isFinite(l.distance)&&Number.isFinite(l.time))))throw Error('Return route could not be calculated.');
 current={distance:p.distance,time:p.time,feature,a,b};
 $('distance-total').textContent=km(p.distance);$('duration-total').textContent=duration(p.time);
 $('leg-info').textContent=round?'Outbound: '+km(p.legs[0].distance)+' · '+duration(p.legs[0].time)+' | Return: '+km(p.legs[1].distance)+' · '+duration(p.legs[1].time):'One-way journey';
 $('route-addresses').textContent=a.formatted+' → '+b.formatted+(round?' → '+a.formatted:'');
 $('route-result').hidden=false;fuel();status('Route calculated. Travel time is an estimate, not live traffic.');
 }catch(e){if(v===routeVersion&&e.name!=='AbortError')status(e.message||'Route unavailable.');}
 finally{if(v===routeVersion){routeRequest=null;$('calculate-route').disabled=false;}}
}
$('calculate-route').addEventListener('click',calculate);
$('map-toggle').addEventListener('click',()=>{
 if(!current)return;
 const el=$('route-map');if(!el.hidden){el.hidden=true;$('map-toggle').textContent='Show interactive map';if(mapTiles){map.removeLayer(mapTiles);mapTiles=null;}return;}
 if(!window.L){status('Map library unavailable. Distance results remain valid.');return;}
 el.hidden=false;$('map-toggle').textContent='Hide interactive map';
 if(!map){map=L.map(el,{scrollWheelZoom:false});layers=L.featureGroup().addTo(map);}
 if(!mapTiles){mapTiles=L.tileLayer('https://maps.geoapify.com/v1/tile/osm-carto/{z}/{x}/{y}.png?apiKey='+encodeURIComponent(key),{maxZoom:19,crossOrigin:'anonymous',attribution:'<a href="https://www.geoapify.com/">Geoapify</a> | © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);mapTiles.on('tileerror',()=>{status('Some map tiles could not load. Check API access or quota; route metrics are unaffected.');});}
 layers.clearLayers();L.geoJSON(current.feature,{style:{color:'#087f8c',weight:5}}).addTo(layers);
 for(const [label,p] of [['A',current.a],['B',current.b]])L.circleMarker([p.lat,p.lon],{radius:8,color:'#fff',weight:2,fillColor:label==='A'?'#007f89':'#17334f',fillOpacity:1}).bindTooltip(label,{permanent:true,direction:'top'}).addTo(layers);
 map.invalidateSize();map.fitBounds(layers.getBounds(),{padding:[25,25],maxZoom:16});
});
function tab(route){
 $('postcode-module').hidden=route;$('distance-module').hidden=!route;
 $('tab-postcode').setAttribute('aria-pressed',String(!route));$('tab-route').setAttribute('aria-pressed',String(route));
 if(route&&map&&!$('route-map').hidden)map.invalidateSize();
}
$('tab-postcode').addEventListener('click',()=>tab(false));$('tab-route').addEventListener('click',()=>tab(true));
if(!key){status('Distance service is not configured. The postcode finder remains available.');for(const id of ['a-address','b-address','a-search','b-search','calculate-route'])$(id).disabled=true;}
})();