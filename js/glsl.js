// The lens rolls off bright values a little; this undoes it, so stone, cakes and brand colours land exactly as photographed.
export const tone = 'vec3 unbend(vec3 c){ return mix(c,.7-.6*log(max(vec3(.015),1.-(c-.7)/.6)),step(.7,c)); }';
