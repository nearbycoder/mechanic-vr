// Mechanic VR extension for Blood XR. An sRGB light probe supplies the sharp
// workshop reflections. Its mip chain approximates the wider lobe of rough
// metals. The second texture is shared by the floor, worn paint and castings.
export const AUTOMOTIVE = `
#if SHADE == LIT
uniform mediump sampler2D u_shop;
uniform mediump sampler2D u_grit;
uniform mediump sampler2D u_oxide;
in highp vec3 v_place;
in highp vec3 v_part;
flat in highp float v_wear;
vec3 probe(highp vec3 d, float lod) {
  highp vec2 uv = vec2(0.5+atan(d.x,-d.z)*0.15915494, 0.5-asin(clamp(d.y,-1.0,1.0))*0.31830989);
  bool outside=e_horizon.w>0.0;
  if(outside) uv.y=1.0-uv.y;
  if(e_horizon.w>27.5) {
    bool wet=e_horizon.w>28.5;
    uv.x=(wet?0.92:0.846)-uv.x;
    uv.y-=wet?0.024:0.043;
  }
  vec3 value = textureLod(u_shop,uv,lod).rgb;
  return value*(outside ? 1.95+3.2*value : 1.16+9.5*value*value);
}
vec3 shop(vec3 base, vec3 n, vec3 v, vec3 shaded) {
  float style=m_params.w;
  if (style < 0.5) return shaded;
  highp vec3 r=reflect(-v,n);
  float g=1.0-clamp(dot(n,v),0.0,1.0);
  float fresnel=g*g*g*g*g;
  float h=clamp(n.y*0.5+0.5,0.0,1.0);
  float lobe=m_info.w;
  vec3 cool=vec3(0.52,0.70,1.0);
  vec3 ember=vec3(1.0,0.075,0.036);
  vec3 rim=(cool*max(0.0,dot(n,vec3(0.78,0.52,-0.34))) + ember*max(0.0,dot(n,vec3(-0.31,0.42,-0.85))))*0.24;
  vec3 result=shaded;
  float grime=clamp(max(m_params.x,mod(v_wear,2.0)),0.0,1.0);
  // The oblique projection stays with the part through lifting, spinning
  // on the bench and body movement. It avoids a smear on a vertical face.
  highp vec2 panel=vec2(v_part.x*0.91+v_part.z, v_part.y+v_part.x*0.41-v_part.z*0.53);
  if(style==12.0) {
    // Tilted beds and wind-scoured ledges. Project in course coordinates
    // so the rock detail wraps with the roadside geometry at speed.
    highp vec3 rock=v_place+vec3(e_surface.y,0.,-e_surface.x);
    highp vec2 slope=vec2(rock.x*0.35+rock.z,rock.y+rock.x*0.267-rock.z*0.128);
    float grain=texture(u_grit,slope*0.412).r;
    float pore=texture(u_oxide,slope*0.103).g;
    float band=rock.y*2.11+rock.z*0.069+rock.x*0.097+grain*0.325+pore*0.09;
    float crack=1.0-smoothstep(0.0,0.09,abs(fract(band)-0.5));
    float wide=smoothstep(0.59,0.968,fract(band*0.347));
    float sky=0.33+0.72*h*h;
    vec3 patina=base*(0.526+1.86*grain+pore*0.643+wide*0.32)*(1.0-0.46*crack);
    return (patina*sky+shaded*0.31+vec3(.036,.022,.025)*h)*(0.48+0.52*smoothstep(-0.08,0.71,rock.y));
  }
  if(style==1.0 && e_surface.w>0.5) {
    // One shared body material. A translated or rotated car carries its
    // partial finish with it. A small broken edge keeps the passes visible.
    float scuff=texture(u_grit,panel*1.4).r;
    highp float z=dot(vec3(v_place.xz,1.),e_surface.xyz);
    highp float band=clamp(floor((1.-z)*4.+(scuff-0.25)*0.10),0.,7.);
    bool covered=mod(floor(e_surface.w/exp2(band)),2.)>0.5;
    bool spraying=e_surface.w>=256.;
    if(covered!=spraying) {
      vec3 grey=vec3(0.248,0.268,0.313)*(0.12+0.72*h*h+scuff*0.49)+rim*0.09;
      return grey+vec3(0.024,0.027,0.032)*g;
    }
  }
  if (style==8.0 || style==11.0) {
    if(style==11.0 && e_surface.w<0.) {
      highp vec2 road=v_place.xz+vec2(e_surface.y,-e_surface.x);
      bool gravel=e_surface.w<-1.5;
      highp vec2 q=road*vec2(0.55,0.372);
      vec3 grain=texture(u_grit,q).rgb;
      float coat=texture(u_grit,road*0.057).r;
      float ruts=abs(fract((road.x+0.2)*0.316)-0.5);
      float lines=1.0-smoothstep(0.015,0.073,abs(ruts-0.231));
      float dark=1.0-0.21*lines*(0.37+coat);
      float verge=smoothstep(5.4,6.51,abs(road.x));
      if (gravel) {
        vec3 stones=texture(u_oxide,road*0.448).rgb;
        vec3 terrain=mix(vec3(0.097,0.066,0.058),vec3(0.142,0.086,0.057),verge);
        float pooling=1.0-smoothstep(0.041,0.153,coat+grain.g*0.103);
        vec3 wet=probe(normalize(r+vec3(grain.r-0.176,0.,grain.b-0.12)*0.196),3.1);
        return (terrain*(0.47+grain.g*2.8+stones.r*0.67+coat)*dark)*(1.0-pooling*0.55)+wet*(0.024+pooling*(0.083+0.46*fresnel));
      }
      vec3 stone=mix(vec3(0.045,0.044,0.049),vec3(0.12,0.091,0.078),verge);
      float glare=pow(max(0.,dot(normalize(r),normalize(vec3(0.36,0.028,-0.95)))),36.);
      return stone*dark*(0.75+grain.r*2.03+coat*0.85)+vec3(1.,0.49,0.173)*glare*(0.033+grain.r*0.27)*fresnel+probe(r,4.7)*0.08*fresnel;
    }
    highp vec2 uv=v_place.xz*0.204;
    vec3 cement=texture(u_grit,uv).rgb;
    float blotch=texture(u_grit,uv*0.51+0.16).r;
    vec2 edge=abs(fract(v_place.xz/2.15+0.5)-0.5);
    float crack=smoothstep(0.497,0.499,max(edge.x,edge.y));
    float wet=1.0-smoothstep(0.055,0.206,blotch);
    float center=1.0-smoothstep(1.2,8.7,length(v_place.xz));
    vec3 floorColor=base*(0.081+1.47*cement.r)*(0.72+blotch)*(1.0-0.64*crack);
    if(style==11.0) return floorColor*1.35;
    r.xz+=(cement.r-0.13)*0.104;
    r=normalize(r+vec3(v_place.x*0.062,0.0,v_place.z*0.062));
    vec3 glare=probe(r,3.0+2.5*(1.0-wet));
    vec3 wash=vec3(0.0);
    wash+=ember*exp(-abs(v_place.x+3.7)*1.4)*0.085;
    wash+=cool*exp(-abs(v_place.x-4.1)*1.25)*0.088;
    result=(floorColor*(1.0-0.29*wet)+wash+glare*(0.021+0.042*wet+0.16*fresnel))*(0.28+0.68*center);
  } else if (style==9.0) {
    highp vec2 tc=vec2(v_place.x+v_place.z,v_place.y)*0.25;
    float wear=texture(u_grit,tc).r;
    result=(shaded+0.004)*(0.32+1.7*wear)*(0.52+0.48*smoothstep(0.0,1.5,v_place.y));
  } else if (style==6.0) {
    result=vec3(0.003,0.009,0.016)+probe(r,1.0)*(0.14+0.57*fresnel);
  } else if(style==1.0 || style==2.0 || style==3.0 || style==7.0 || style==10.0) {
    float wide=clamp((lobe-0.12)*11.0,0.0,6.0);
    vec3 mir=probe(r,wide);
    float metal=m_emissive.w;
    if(style==1.0) {
      // Colored base coat under a colorless clear coat. The edge of each
      // pressed sheet reflects the strip lights before the diffuse base.
      vec3 paint=base*(0.1+0.61*h*h+rim*1.9);
      result=paint*0.59+shaded*0.49 + (0.038+base*0.123+0.47*fresnel)*mir;
      result+=base*0.28*max(0.0,dot(n,vec3(-0.74,0.28,0.49)));
      result+=vec3(0.038,0.051,0.073)*g*g*g;
      if(m_params.y>0.5) {
        // Two paint lobes. At grazing angles a pearlescent flake coat
        // shifts toward the neighboring hue under the clear lacquer.
        float angle=smoothstep(0.09,0.92,g);
        highp vec3 code=mod(floor(m_params.y/vec3(65536.0,256.0,1.0)),256.0)/255.0;
        vec3 edgeColor=code*code;
        float sparkle=texture(u_grit,panel*6.6).g;
        vec3 sheen=(edgeColor*0.74+vec3(0.027,0.028,0.032))*(0.24+h);
        result=mix(result,result*0.45+sheen,angle*0.71)
              + (0.069+0.43*sparkle)*(base+edgeColor*0.25)*(mir+0.28);
      }
    } else {
      result=shaded*(1.0-0.57*metal) + base*(0.095+rim*0.87) + mir*(0.035+metal*base*0.88+fresnel*0.32);
    }
  } else {
    result=shaded*0.78+base*(0.094+rim*0.5)+vec3(0.019,0.025,0.037)*g*g;
  }
  if(grime>0.005){
    highp vec2 uv=panel*(style==1.0 ? 0.456 : 1.86)+vec2(0.132,0.511);
    vec3 flakes=texture(u_oxide,uv).rgb;
    float pit=texture(u_grit,uv*2.84).g;
    float scale=clamp((grime-0.06)*1.33,0.0,1.0);
    float rust=(1.0-smoothstep(0.04,0.11+0.39*scale,flakes.g))*scale;
    vec3 corrosion=flakes*vec3(0.95,0.76,0.59)+vec3(0.037,0.011,0.003);
    if(style==5.0 || style==10.0 || style==6.0 || style==7.0){
      vec3 mud=mix(vec3(0.023,0.022,0.02),vec3(0.17,0.135,0.084),min(1.0,pit*2.5));
      result=mix(result*(1.0-0.23*grime),mud*(0.25+h*0.39),0.54*rust);
    }else{
      float soot=clamp(0.8-2.4*pit,0.0,1.0)*grime;
      vec3 dull=mix(result,shaded*0.67+base*0.1+vec3(0.035,0.029,0.025),grime*0.71);
      dull*=1.0-0.37*soot;
      result=mix(dull,corrosion*(0.24+h*0.77),rust);
    }
  }
  if(v_wear>1.9)result+=vec3(0.009,0.32,0.48)*(0.078+g*g*1.21);
  return max(result,vec3(0.0003));
}
#endif
`;
