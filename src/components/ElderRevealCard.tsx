import { useState } from 'react';
import { IconEye, IconShield } from './Icons';

interface Props {
  onReveal: () => void;
}

/**
 * بطاقة كشف شيخ الصالحين — تظهر له فقط في النقاش والتصويت.
 * الكشف علني ونهائي ويرفع وزن صوته إلى ×3.
 */
export function ElderRevealCard({ onReveal }: Props) {
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="elder-reveal-card">
      <span className="elder-reveal-icon"><IconShield size={26} /></span>
      <div className="elder-reveal-copy">
        <b>أنت شيخ الصالحين</b>
        {confirming ? (
          <p>
            الكشف علني ولا يمكن التراجع عنه، وسيرى الجميع دورك. بعد التأكيد يصبح صوتك ×3 حتى نهاية الجولة.
          </p>
        ) : (
          <p>
            صوتك الآن صوت واحد. يمكنك الكشف عن دورك علناً ليصبح صوتك ×3، لكن المافيا ستعرف من أنت.
          </p>
        )}
      </div>
      <div className="elder-reveal-actions">
        {confirming ? (
          <>
            <button type="button" className="btn btn-primary btn-sm" onClick={onReveal}>
              <IconEye size={16} /> تأكيد الكشف
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>
              تراجع
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirming(true)}>
            <IconEye size={16} /> الكشف عن الدور
          </button>
        )}
      </div>
    </section>
  );
}
