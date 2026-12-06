// One manual gate preference for the two summit views in this tab.
// Reduced motion and low graphics override presentation without changing the choice.
export function createGateParticleChoice(){
  const key='earth-summit-static-particles';
  let still=false;
  let unsaved=false;
  return {
    read(){
      if(unsaved)return still;
      try{still=sessionStorage.getItem(key)==='on';}catch{}
      return still;
    },
    set(value){
      still=value;
      try{sessionStorage.setItem(key,still?'on':'off');unsaved=false;}catch{unsaved=true;}
    }
  };
}
