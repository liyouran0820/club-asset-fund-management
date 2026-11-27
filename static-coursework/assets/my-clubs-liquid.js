(() => {
 const grid=document.querySelector('[data-membership-grid]');if(!grid)return;
 const fine=matchMedia('(hover:hover) and (pointer:fine)'),motion=matchMedia('(prefers-reduced-motion:reduce)');
 let frame=0,lastCard=null;
 function reset(card){if(!card)return;for(const key of ['--tilt-x','--tilt-y','--pointer-x','--pointer-y'])card.style.removeProperty(key);}
 grid.addEventListener('pointermove',event=>{
  if(!fine.matches||motion.matches||event.pointerType==='touch')return;
  const card=event.target.closest('.member-club-card');if(!card||!grid.contains(card))return;
  const x=event.clientX,y=event.clientY;
  if(frame)cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{frame=0;if(lastCard!==card)reset(lastCard);lastCard=card;const rect=card.getBoundingClientRect();if(!rect.width||!rect.height)return;const px=Math.max(0,Math.min(1,(x-rect.left)/rect.width)),py=Math.max(0,Math.min(1,(y-rect.top)/rect.height));card.style.setProperty('--pointer-x',(px*100)+'%');card.style.setProperty('--pointer-y',(py*100)+'%');card.style.setProperty('--tilt-x',((.5-py)*5)+'deg');card.style.setProperty('--tilt-y',((px-.5)*5)+'deg');});
 });
 grid.addEventListener('pointerout',event=>{const card=event.target.closest('.member-club-card');if(card&&!card.contains(event.relatedTarget)){if(frame)cancelAnimationFrame(frame);frame=0;reset(card);if(lastCard===card)lastCard=null;}});
 motion.addEventListener('change',()=>{if(frame)cancelAnimationFrame(frame);frame=0;reset(lastCard);lastCard=null;});
})();
