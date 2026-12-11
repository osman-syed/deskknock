import { useEffect, useInsertionEffect, useState } from 'react';
import { castUrl, framesFor, type Frame, type MessagePose } from '../../core/cast';

const CSS = `
.dk-cast { width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center; }
.dk-cast-in { width: 100%; height: 100%; transform-origin: 50% 100%;
  filter: drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 8px 10px #0006); }
.dk-cast-in.anim { animation: dk-breathe 3.2s ease-in-out infinite alternate, dk-sway 5s ease-in-out infinite alternate; }
.dk-cast-in img { width: 100%; height: 100%; object-fit: contain; display: block; }
@keyframes dk-breathe { from { scale: 1 1; } to { scale: 1.006 1.016; } }
@keyframes dk-sway { from { rotate: -1deg; } to { rotate: 1deg; } }
`;

/** One shared <style> per document (the picker shows 24+ figures), added on first mount. */
function injectCss(): void {
  if (document.head.querySelector('style[data-dk-cast]')) return;
  const el = document.createElement('style');
  el.setAttribute('data-dk-cast', '');
  el.textContent = CSS;
  document.head.appendChild(el);
}

const WAVE_MS = 260;
const BLINK_MS = 150;

interface Props {
  characterId: string; pose: MessagePose; lean?: boolean; animate?: boolean; rand?: () => number;
}

function Inner({ characterId, pose, lean, animate, rand }: Required<Omit<Props, 'rand'>> & { rand: () => number }) {
  const frames = framesFor(pose);
  const [step, setStep] = useState(0);
  const [blink, setBlink] = useState(false);
  // 0 = ok, 1 = fell back to idle, 2 = idle failed too
  const [failed, setFailed] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (!animate || failed) return;
    if (frames.length > 1) {
      const t = setInterval(() => setStep((s) => (s + 1) % frames.length), WAVE_MS);
      return () => clearInterval(t);
    }
    if (pose !== 'idle') return;
    let t: ReturnType<typeof setTimeout>;
    const wait = () => { t = setTimeout(() => { setBlink(true); t = setTimeout(() => { setBlink(false); wait(); }, BLINK_MS); }, 3000 + rand() * 2000); };
    wait();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, failed, pose]);

  const frame: Frame = failed ? 'idle' : blink ? 'blink' : frames[step % frames.length];
  if (failed === 2) return null;
  const onError = () => setFailed(frame === 'idle' ? 2 : 1);

  return (
    <div className="dk-cast" style={lean ? { transform: 'rotate(-90deg)' } : undefined}>
      <div className={'dk-cast-in' + (animate ? ' anim' : '')}>
        <img data-frame={frame} src={castUrl(characterId, frame + '.webp')} alt="" onError={onError} draggable={false} />
      </div>
    </div>
  );
}

export function CastFigure({ characterId, pose, lean = false, animate = true, rand = Math.random }: Props) {
  useInsertionEffect(injectCss, []);
  return <Inner key={characterId + pose} characterId={characterId} pose={pose} lean={lean} animate={animate} rand={rand} />;
}

export function CastFace({ characterId, size }: { characterId: string; size: 32 | 64 }) {
  return <img src={castUrl(characterId, 'face64.png')} width={size} height={size} alt="" />;
}
