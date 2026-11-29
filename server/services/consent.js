/**
 * Згода на обробку персональних даних (Закон України «Про захист персональних даних», ст. 11).
 * Згода надається активною дією (галочка), фіксується дата і версія тексту політики —
 * так її можна перевірити. Відкликання згоди — видалення акаунта в особистому кабінеті.
 */
export const CONSENT_VERSION = '2026-11';

export const consentFields = () => ({ consentAt: new Date().toISOString(), consentVersion: CONSENT_VERSION });

/** Чи надав користувач згоду (активна галочка у формі). */
export const gaveConsent = (body) => body?.consent === true || body?.consent === 'true';
