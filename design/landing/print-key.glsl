precision highp float;
/** @resolution */
uniform vec2 u_resolution;
/** @content */
uniform sampler2D u_content;
void main(){
vec2 uv=gl_FragCoord.xy/u_resolution;
vec4 src=texture2D(u_content,uv);
float green=src.g-max(src.r,src.b);
float key=smoothstep(.018,.075,green)*(1.0-smoothstep(.44,.62,src.g));
// Keep the lime Total due row, and only that: a wider box also keeps the green backdrop beside the paper.
if(uv.x>.342 && uv.x<.68 && uv.y>.453 && uv.y<.5)key=0.;
vec2 px=gl_FragCoord.xy;
float scanY=476.;
vec2 cell=mod(px,5.8)-2.9;
float lum=dot(src.rgb,vec3(.2126,.7152,.0722));
float r=3.25*pow(1.-lum,.67);
float dotInk=1.-smoothstep(r-.55,r+.55,length(cell));
vec3 tint=mix(vec3(.961,1.,.817),vec3(.055,.196,.168),dotInk);
vec3 printCol=mix(tint,vec3(.055,.196,.168),.16*(1.-lum));
float gate=step(scanY,u_resolution.y-px.y);
vec3 col=mix(src.rgb,printCol,gate);
float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
gl_FragColor=vec4(col*src.a,src.a)*(1.0-key)*smoothstep(.012,.025,edge);
}
