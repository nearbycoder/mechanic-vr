import { readFileSync } from 'node:fs';
const iwer = readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8');

// Only the input device is synthetic. The game loads its unmodified build
// and requests the session, reference spaces and WebGL layer itself.
export const start = (device) =>
  iwer +
  `;
  window.isHand=${device === 'android'};
  const profile=window.isHand?{
    name:'Android XR',supportedSessionModes:['inline','immersive-vr','immersive-ar'],
    supportedFeatures:['viewer','local','local-floor','hand-tracking','layers','unbounded'],
    internalNominalFrameRate:72,supportedFrameRates:[],isSystemKeyboardSupported:true,
    interactionMode:'world-space',environmentBlendModes:{'immersive-vr':'opaque','immersive-ar':'alpha-blend'},
    userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36'
  }: ${device === 'quest3s'} ? {...IWER.metaQuest3, name:'Meta Quest 3S', userAgent:IWER.metaQuest3.userAgent.replace('Quest 3','Quest 3S'),internalNominalFrameRate:72}:IWER.metaQuest3;
  window.headset=new IWER.XRDevice(profile);
  headset.installRuntime({forceInstall:true});
  headset.position.set(0,1.25,0);
  if(isHand){
    headset.primaryInputMode='hand';
    for(const prop of ['frameRate','supportedFrameRates','updateTargetFrameRate'])delete XRSession.prototype[prop];
    Object.defineProperty(navigator,'userAgentData',{value:{getHighEntropyValues:async()=>({formFactors:['XR']})},configurable:true});
    for(const h of ['left','right'])headset.hands[h].inputSource.profiles.splice(0,9,'generic-hand-select-grasp','generic-hand-select','generic-hand');
  }
  window.leftHand=isHand?headset.hands.left:headset.controllers.left;
  window.rightHand=isHand?headset.hands.right:headset.controllers.right;
  leftHand.position.set(-.3,1.135,-.234);rightHand.position.set(.226,1.16,-.305);
`;
