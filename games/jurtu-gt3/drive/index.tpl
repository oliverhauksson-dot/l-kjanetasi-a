<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jurtu GT3 · Jurtu International Raceway</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#11111f;color:white;font:700 14px Arial,sans-serif;overflow:hidden;user-select:none}
#view{width:100vw;height:100vh;position:absolute;inset:0;z-index:-1}header,footer{position:absolute;display:flex;justify-content:space-between;left:3%;width:94%;align-items:center}header{top:4%}footer{bottom:4%;align-items:flex-end}
.panel{background:#100e20e8;border-left:4px solid #b790ff;padding:13px 19px;transform:skew(-5deg);box-shadow:0 5px 25px #05061730}b{color:#c7f565}small{display:block;font-size:10px;letter-spacing:2px;color:#d5cfed;margin:4px 0}strong{font-size:21px;font-style:italic;letter-spacing:-.5px}#map{width:173px;height:150px;filter:drop-shadow(0 2px 4px #0009)}
#status,#hint{position:absolute;left:50%;transform:translateX(-50%);background:#0f1021ea;padding:13px 22px;text-align:center;white-space:nowrap}#hint{bottom:5%;line-height:1.7}#status{top:6%;color:#c7f565;letter-spacing:2px}#status:empty{display:none}
#speed{font-size:56px;font-style:italic;line-height:1}#gear{font-size:36px;color:#cbff66;margin-right:15px}#bars{height:5px;background:#b793ff;margin:8px 0}#clock,#speed{font-variant-numeric:tabular-nums}
@media(max-width:820px){#hint{bottom:23%;font-size:11px}#map{width:105px;height:100px}.panel{padding:8px}#speed{font-size:38px}}
@media(min-width:2300px){header,footer{zoom:1.6}#hint,#status{zoom:1.6}} @media(min-width:3400px){header,footer,#hint,#status{zoom:2}}
header,footer,#hint,#status{pointer-events:none}
.panel{transform:none;border:1px solid #ffffff24;border-radius:8px;box-shadow:0 5px 22px #07121d30;background:linear-gradient(115deg,#0b0e19f2,#15162dde);}
header .panel:first-child{border-left:4px solid #b993ff}
header .panel:last-child{text-align:right;min-width:155px}
#quality{font-size:9px;color:#b1bacf;letter-spacing:1.25px}
#clock{font:italic 700 26px Arial;font-variant-numeric:tabular-nums}
#lap{color:#ceff75}
#hint{background:#101220e6;line-height:2.22;font:600 12px/2.3 Arial;border:1px solid #ffffff28;border-radius:9px;color:#edf0ff}
#hint b{background:#38384d;display:inline-block;border:1px solid #ffffff36;min-width:22px;line-height:19px;padding:0 5px;margin:2px 2px 2px 5px;border-bottom:2px solid #79798d;border-radius:4px;color:white}
#hint b:first-child{background:#c8ff68;color:#171527;border-color:#86b336}
#bars{border-radius:3px}#gear{display:inline-block;font-weight:900;font-style:italic}
#sector{letter-spacing:1.35px}
@media(max-height:760px){header,footer{zoom:.84}#hint{zoom:.9}#raceHud{font-size:12px}}
#fps{font-variant-numeric:tabular-nums;color:#ccfb8a}
</style>
<canvas id="view"></canvas><canvas id="windscreen" hidden></canvas><canvas id="names" hidden style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>
<style>
#standings{--row:min(3.95vh,2.5em);font:700 clamp(11px,1vw,23px) Arial,sans-serif;position:absolute;left:3%;top:46%;transform:translateY(-50%);width:min(21vw,17em);pointer-events:none;color:#f5f6ff;overflow:hidden;border-radius:.52em;background:linear-gradient(110deg,#080d1bf2,#181a2fd4);box-shadow:0 4px 18px #0003;font-variant-numeric:tabular-nums}
#standings .tableTitle{display:flex;align-items:center;justify-content:space-between;font-size:.76em;letter-spacing:.13em;background:#0d1021f2;padding:0 1.1em;height:var(--row);border-bottom:1px solid #b993ff70}
#standings .tableTitle span{font-size:.95em;color:#c1bfd2}
#runningOrder{position:relative;height:calc(8 * var(--row))}
.driverRow{position:absolute;top:0;left:0;width:100%;height:var(--row);display:grid;align-items:center;grid-template-columns:2.3em .28em 1fr 4.5em;border-bottom:1px solid #ffffff13;transition:transform .36s cubic-bezier(.2,.85,.28,1);background:#0e112360}
.driverRow strong{text-align:center;font-size:1.03em}.driverRow i{height:55%;border-radius:2px}
.driverRow span{margin-left:.66em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.driverRow em{font:700 .83em Arial;text-align:right;padding-right:.8em;color:#cccede}
.driverRow.local{background:#c6fa58;color:#111626;z-index:1}.driverRow.local em{color:#111626}
.driverRow[data-move=up] em{color:#8aff9b}.driverRow[data-move=down] em{color:#ff9089}
.driverRow.local[data-move=up] em{color:#11511f}.driverRow.local[data-move=down] em{color:#92142b}
#radar{width:100vw;height:100vh;position:absolute;inset:0;pointer-events:none}
@media(max-height:720px){#standings{top:43%;--row:3.7vh}#map{height:106px;width:122px}}
@media(max-width:900px){#standings{width:24vw}.driverRow{grid-template-columns:1.85em .24em 1fr 3.9em}}
@media(max-height:540px){#standings{top:45%;--row:3.55vh;font-size:10px}#map{height:68px;width:80px}}
@media(prefers-reduced-motion:reduce){.driverRow{transition:none}}
</style>
<canvas id="radar" hidden></canvas>
<aside id="standings" aria-label="Live race order" hidden><div class="tableTitle">STANDINGS <span>GAP</span></div><div id="runningOrder"></div></aside>

<header><div class="panel"><strong>JURTU <b>GT3</b></strong><small>INTERNATIONAL RACEWAY &nbsp; / &nbsp; 10.8 KM</small><small id="quality"></small><small id="fps"></small></div><div class="panel"><small id="lap">LAP 01</small><strong id="clock">0:00.000</strong><small id="best">BEST &nbsp; —</small></div></header>
<footer><div><canvas width="346" height="300" id="map"></canvas><div class="panel"><small id="sector">VALLEY</small><canvas width="348" height="66" style="width:164px;height:31px" id="profile"></canvas></div></div><div class="panel" style="min-width:184px"><small id="surface">ASPHALT</small><span id="gear">N</span><span id="speed">000</span><div id="bars"></div><small>KM/H &nbsp; · &nbsp; <span id="load">0 N</span> AERO</small></div></footer>
<div id="hint"><b>W</b> Accelerate &nbsp; <b>S</b> Brake / Reverse &nbsp; <b>A D</b> Steer<br><b>C</b> Camera &nbsp; <b>R</b> Reset &nbsp; <b>P</b> Pause &nbsp; <b>M</b> Sound &nbsp; <b>Q</b> Graphics &nbsp; <b>L</b> Line &nbsp; <b>Esc</b> Lobby</div>
<div id="status">LOADING CIRCUIT</div>
<script>window.onerror=(m,src,l)=>document.getElementById('status').textContent=m+' '+l</script>
<!--scripts-->
