'use client';

import { YenInput } from '@/components/YenInput';
import { yenOf } from '@/lib/yen';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DEAL_METHODS, isDealMethod, type DealMethod } from '@/lib/deal-method';
import { Camera, ImagePlus, X, Loader2, Check, Wand2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { BODY_TYPES, TRANSMISSIONS, FUELS, PREFECTURES, DRIVETRAINS, COLORS, EQUIPMENT_GROUPS } from '@/lib/constants';
import { formMakers, formModels } from '@/lib/maker-options';
import { isoToJstInput, jstInputToIso } from '@/lib/jst-datetime';
import type { Listing, ListingImage } from '@/lib/types';
import { AiDescriptionButton } from '@/components/AiDescriptionButton';
import { PriceGuide } from '@/components/PriceGuide';
import { formatYen } from '@/lib/format';
import { guideIndex } from '@/lib/photo-guide';
import { DRAFT_VERSION, initialFlow, missingRequired, type SlotStatus, type DraftPhoto } from '@/lib/photo-flow';
import { loadPhotoDraft, savePhotoDraft, clearPhotoDraft } from '@/lib/photo-draft';
import { PhotoStepFlow, type FlowNav } from '@/components/listing-photos/PhotoStepFlow';
import { newUuid, TimeoutError, withTimeout } from '@/lib/with-timeout';
import { maskContacts } from '@/lib/moderation';
import { LEVEL_LABEL, type CheckFinding, type CheckLevel } from '@/lib/listing-check';
import { VideoUploadField, videoDraftStorageKey, clearVideoDraft } from '@/components/listing-video/VideoUploadField';
import { ownVideoPath, resolveVideoUrl, VIDEO_BUCKET } from '@/lib/listing-video';

const CURRENT_YEAR = new Date().getFullYear();
const OTHER_MODEL = '__other';
// 応答がないときに待つ上限。超えたら理由を出して、保存ボタンを押せる状態に戻す
const CHECK_WAIT_MS = 15_000;
const SAVE_WAIT_MS = 30_000;
const PHOTO_WAIT_MS = 60_000;
const SAVE_TIMEOUT = '通信の応答がありません。入力内容は残っています。電波のよい場所で、もう一度保存ボタンを押してください。';
const STORAGE_MARKER = '/listing-images/';

function pathFromUrl(url: string): string | null {
  const i = url.indexOf(STORAGE_MARKER);
  return i >= 0 ? url.slice(i + STORAGE_MARKER.length) : null;
}

function withoutDealMethod<T extends { deal_method?: string }>(fields: T): Omit<T, 'deal_method'> {
  const { deal_method: _d, ...rest } = fields;
  void _d;
  return rest;
}

function numOrNull(v: FormDataEntryValue | null): number | null {
  return yenOf(v) || null;
}

type ImageItem = {
  key: string;
  url: string;
  file?: File;
  dbId?: string;
  caption?: string;
  carried?: boolean; // 査定から引き継いだ既存URL（再アップロード不要）
};

export type ListingInitial = {
  maker?: string;
  model?: string;
  year?: number;
  mileage_km?: number;
  price?: number;
  body_type?: string | null;
  transmission?: string | null;
  fuel?: string | null;
  color?: string | null;
  prefecture?: string | null;
  repair_history?: boolean;
  vin?: string | null;
  description?: string | null;
  listing_type?: 'direct' | 'proxy';
};

export function ListingForm({
  userId,
  listing,
  existingImages = [],
  initial,
  initialImages = [],
  fromAppraisalId,
  dealerId = null,
}: {
  userId: string;
  listing?: Listing;
  existingImages?: ListingImage[];
  initial?: ListingInitial;
  initialImages?: { url: string; caption?: string | null }[];
  fromAppraisalId?: string;
  dealerId?: string | null;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const isEdit = !!listing;
  // 取引の方法（個人の出品のみ）。査定結果から ?deal=direct|escrow で引き継げる。
  const initialDeal = sp.get('deal') ?? (listing as unknown as { deal_method?: string } | undefined)?.deal_method;
  const [dealMethod, setDealMethod] = useState<DealMethod>(isDealMethod(initialDeal) ? initialDeal : 'either');
  const ownedEquipment = new Set<string>((listing as unknown as { equipment?: string[] | null } | undefined)?.equipment ?? []);

  // ウィザード/査定から引き継いだパラメータ（クエリ優先、なければ initial）
  const wizardMaker       = sp.get('maker') ?? initial?.maker ?? '';
  const wizardModel       = sp.get('model') ?? initial?.model ?? '';
  const wizardYear        = sp.get('year') ? Number(sp.get('year')) : (initial?.year ?? null);
  const wizardMileage     = sp.get('mileage_km') ? Number(sp.get('mileage_km')) : (initial?.mileage_km ?? null);
  const wizardAiMin       = sp.get('ai_price_min') ? Number(sp.get('ai_price_min')) : null;
  const wizardAiMax       = sp.get('ai_price_max') ? Number(sp.get('ai_price_max')) : null;
  const wizardType        = (sp.get('listing_type') ?? initial?.listing_type ?? 'direct') as 'direct' | 'proxy';

  const [extraModels, setExtraModels] = useState<string[]>([]);
  const [otherModel, setOtherModel] = useState(false);
  const [price, setPrice] = useState<number | null>(listing?.price ?? (wizardAiMin && wizardAiMax ? Math.round((wizardAiMin + wizardAiMax) / 2) : initial?.price ?? null));
  const [maker, setMaker] = useState(listing?.maker ?? wizardMaker);
  const [modelVal, setModelVal] = useState(listing?.model ?? wizardModel);
  const [year, setYear] = useState<number | null>(listing?.year ?? (wizardYear || null));
  const [mileageKm, setMileageKm] = useState<number | null>(listing?.mileage_km ?? (wizardMileage || null));
  // 出品は選択なし。出品後は購入希望者とチャットで自分でやり取り（手数料0円）。
  const [listingType] = useState<'direct' | 'proxy'>(listing?.listing_type ?? wizardType);
  const [description, setDescription] = useState(listing?.description ?? initial?.description ?? '');
  const [ownerComment, setOwnerComment] = useState((listing as unknown as { owner_comment?: string | null } | undefined)?.owner_comment ?? '');
  const [images, setImages] = useState<ImageItem[]>(() => {
    if (existingImages.length > 0) {
      return [...existingImages]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((img) => ({ key: img.id, url: img.url, dbId: img.id, caption: img.caption ?? undefined }));
    }
    // 査定から引き継いだ写真（既存URL・再アップロード不要）
    return initialImages.map((img, i) => ({
      key: `carried-${i}`,
      url: img.url,
      caption: img.caption ?? undefined,
      carried: true,
    }));
  });
  const [removedIds, setRemovedIds] = useState<string[]>([]);

  // ── 写真の撮影フロー（1画面1カット → 9枚の確認一覧）
  const [slotStatus, setSlotStatus] = useState<Record<string, SlotStatus>>({});
  // 既に写真がある（編集・査定からの引き継ぎ）なら一覧から、なければフロントから始める。
  const [photoNav, setPhotoNav] = useState<FlowNav>(() =>
    images.length > 0 ? { view: 'summary', step: 0, fromSummary: false } : { ...initialFlow([], {}), fromSummary: false },
  );
  const [photoMissingAlert, setPhotoMissingAlert] = useState(false);
  const photoSectionRef = useRef<HTMLDivElement>(null);
  // 新規出品（査定からの引き継ぎ以外）は、撮った写真と進み具合をこの端末（IndexedDB）に下書き保存する。
  // サーバーへは送らない。出品が完了したら消す。
  const draftKey = !isEdit && initialImages.length === 0 ? `listing-photos:${userId}:${dealerId ?? 'self'}` : null;
  const [draftReady, setDraftReady] = useState(!draftKey);
  const [restoredCount, setRestoredCount] = useState<number | null>(null);
  const draftBuffers = useRef(new WeakMap<File, Promise<ArrayBuffer>>());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [savedHref, setSavedHref] = useState<string | null>(null);
  // 新規出品のID。通信が途切れて保存し直しても、同じ出品として扱う（二重に作らない）
  const newIdRef = useRef<string | null>(null);
  // 動画：新規出品はアップロード済みの動画URLをこの端末に下書き保存（再読み込みで消えない）
  const videoDraftKey = !isEdit ? videoDraftStorageKey(userId, dealerId) : null;
  const [videoUploading, setVideoUploading] = useState(false);
  // AI出品チェック：送信前に点検し、見つかったことを表示。「このまま出品」で本保存へ進む。
  const [check, setCheck] = useState<{ findings: CheckFinding[]; polished: string | null } | null>(null);
  const checkedRef = useRef(false);

  // メーカーに応じた車種の候補を足す（かんたん出品と同じ候補）
  useEffect(() => {
    setExtraModels([]);
    if (!maker) return;
    let cancelled = false;
    fetch(`/api/models?maker=${encodeURIComponent(maker)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { models?: string[] } | null) => { if (!cancelled && d?.models?.length) setExtraModels(d.models); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [maker]);

  // 型式/グレードからAIで仕様・装備を自動入力
  const formRef = useRef<HTMLFormElement>(null);
  const [grade, setGrade] = useState('');
  const [typeCode, setTypeCode] = useState((listing as unknown as { type_code?: string } | undefined)?.type_code ?? '');
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoNote, setAutoNote] = useState<string | null>(null);

  async function autofillFromCode() {
    setAutoNote(null);
    setAutoLoading(true);
    try {
      const res = await fetch('/api/ai/vehicle-spec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maker, model: modelVal, year, grade, code: typeCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        spec?: { body_type: string | null; transmission: string | null; fuel: string | null; drivetrain: string | null; equipment: string[] } | null;
        note?: string; error?: string;
      };
      if (!res.ok) { setAutoNote(data.error ?? '自動入力に失敗しました'); return; }
      const f = formRef.current;
      const spec = data.spec;
      if (!f || !spec) { setAutoNote(data.note ?? '推定できませんでした。手動でご入力ください。'); return; }
      const setSel = (name: string, val: string | null) => {
        if (!val) return;
        const el = f.querySelector<HTMLSelectElement | HTMLInputElement>(`[name="${name}"]`);
        if (el) el.value = val;
      };
      setSel('body_type', spec.body_type);
      setSel('transmission', spec.transmission);
      setSel('fuel', spec.fuel);
      setSel('drivetrain', spec.drivetrain);
      let added = 0;
      for (const eq of spec.equipment ?? []) {
        const el = f.querySelector<HTMLInputElement>(`input[name="equipment"][value="${(window.CSS && CSS.escape) ? CSS.escape(eq) : eq}"]`);
        if (el && !el.checked) { el.checked = true; added++; }
      }
      const filled = [spec.body_type, spec.transmission, spec.fuel, spec.drivetrain].filter(Boolean).length;
      setAutoNote(`✓ 仕様${filled}項目・装備${added}個を自動入力しました（AI推定）。内容をご確認・修正ください。`);
    } catch {
      setAutoNote('自動入力に失敗しました');
    } finally {
      setAutoLoading(false);
    }
  }

  // ガイドスロット（角度指定）に写真を入れる。既に同じ角度があれば差し替え。
  function setSlotFile(label: string, file: File) {
    const existing = images.find((im) => im.caption === label);
    if (existing?.dbId) setRemovedIds((prev) => [...prev, existing.dbId!]);
    setImages((prev) => [
      ...prev.filter((im) => im.caption !== label),
      { key: `slot-${label}-${Date.now()}`, url: URL.createObjectURL(file), file, caption: label },
    ]);
    setSlotStatus((prev) => {
      if (!(label in prev)) return prev;
      const next = { ...prev };
      delete next[label];
      return next;
    });
    setPhotoMissingAlert(false);
  }

  // ── 下書き：開いたときに復元
  useEffect(() => {
    if (!draftKey) return;
    let cancelled = false;
    loadPhotoDraft(draftKey)
      .then((d) => {
        if (cancelled || !d) return;
        const restored: ImageItem[] = d.photos.map((p, i) => {
          const file = new File([p.data], `draft-${i}.jpg`, { type: p.type });
          draftBuffers.current.set(file, Promise.resolve(p.data));
          return { key: `draft-${i}-${Date.now()}`, url: URL.createObjectURL(file), file, caption: p.caption ?? undefined };
        });
        setImages((prev) => (prev.length > 0 ? prev : restored));
        setSlotStatus(d.status);
        setPhotoNav({ view: d.view, step: d.step, fromSummary: false });
        setRestoredCount(restored.length);
      })
      .finally(() => {
        if (!cancelled) setDraftReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  // ── 下書き：変わるたびに保存（少し待ってまとめて）
  const bufferFor = useCallback(async (file: File): Promise<ArrayBuffer> => {
    let p = draftBuffers.current.get(file);
    if (!p) {
      p = compressImage(file).then((f) => f.arrayBuffer());
      draftBuffers.current.set(file, p);
    }
    return p;
  }, []);
  useEffect(() => {
    if (!draftKey || !draftReady) return;
    const t = setTimeout(async () => {
      try {
        const photos: DraftPhoto[] = [];
        for (const im of images) {
          if (!im.file) continue;
          photos.push({ caption: im.caption ?? null, type: 'image/jpeg', data: await bufferFor(im.file) });
        }
        if (photos.length === 0 && Object.keys(slotStatus).length === 0) {
          await clearPhotoDraft(draftKey);
          return;
        }
        await savePhotoDraft(draftKey, { v: DRAFT_VERSION, savedAt: Date.now(), view: photoNav.view, step: photoNav.step, status: slotStatus, photos });
      } catch {
        /* 保存できなくても撮影は続けられる */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [draftKey, draftReady, images, slotStatus, photoNav.view, photoNav.step, bufferFor]);

  // 写真フローが画面の下半分にあるあいだは、サポートチャットの浮遊ボタンを隠す（撮影ボタンに重なるため）
  useEffect(() => {
    const el = photoSectionRef.current;
    const root = document.documentElement;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) root.setAttribute('data-photo-flow-active', '');
        else root.removeAttribute('data-photo-flow-active');
      },
      { rootMargin: '-45% 0px 0px 0px' },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      root.removeAttribute('data-photo-flow-active');
    };
  }, []);

  function discardDraft() {
    if (!window.confirm('撮った写真をすべて消して、フロントから撮り直しますか？')) return;
    if (draftKey) void clearPhotoDraft(draftKey);
    setImages((prev) => prev.filter((im) => !im.file));
    setSlotStatus({});
    setRestoredCount(null);
    setPhotoNav({ view: 'step', step: 0, fromSummary: false });
  }

  function continueToForm() {
    const el = document.getElementById('listing-details');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
  }

  // その他の写真（自由・角度指定なし）
  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).slice(0, 15 - images.length);
    const items: ImageItem[] = picked.map((file, i) => ({
      key: `extra-${Date.now()}-${i}`,
      url: URL.createObjectURL(file),
      file,
    }));
    setImages((prev) => [...prev, ...items]);
    e.target.value = '';
  }

  function removeByKey(key: string) {
    const img = images.find((im) => im.key === key);
    if (img?.dbId) setRemovedIds((prev) => [...prev, img.dbId!]);
    setImages((prev) => prev.filter((im) => im.key !== key));
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (videoUploading) {
      setError('動画のアップロードが終わるまでお待ちください。');
      document.getElementById('listing-video')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    // 新規出品はフロント・リアの写真が必須（未撮影なら写真の一覧へ戻す）
    const missing = !isEdit ? missingRequired(images.map((im) => im.caption)) : [];
    if (missing.length > 0) {
      setError(`${missing.join('・')}の写真が必要です。写真の一覧から撮影してください。`);
      setPhotoMissingAlert(true);
      setPhotoNav({ view: 'summary', step: 0, fromSummary: false });
      checkedRef.current = false;
      setCheck(null);
      setTimeout(() => photoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      return;
    }
    const fd = new FormData(e.currentTarget);
    setSubmitting(true);
    // どこで失敗しても理由を出し、保存ボタンを押せる状態に戻す（車のページへ移るときだけ、そのまま待つ）
    let leaving = false;
    try {
      leaving = await save(fd);
    } catch (err) {
      // Supabase の PostgrestError は Error インスタンスではないため、
      // message/details/hint/code を拾って原因が分かるように表示する。
      const e = (err ?? {}) as { message?: string; details?: string; hint?: string; code?: string };
      const msg = e.message || (err instanceof Error ? err.message : '');
      const extra = [e.details, e.hint, e.code].filter(Boolean).join(' / ');
      setError(msg ? `保存に失敗しました：${msg}${extra ? `（${extra}）` : ''}` : '保存に失敗しました（原因不明）');
      // eslint-disable-next-line no-console
      console.error('[listing save failed]', err);
      // 画面下の固定メニューに隠れないよう、理由が見える位置まで動かす
      setTimeout(() => document.getElementById('listing-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    } finally {
      setProgress(null);
      if (!leaving) setSubmitting(false);
    }
  }

  /** 保存する。別のページへ移るときは true、この画面に残るとき（点検の結果を見せるとき）は false。 */
  async function save(fd: FormData): Promise<boolean> {
    const supabase = createClient();

    const expiresVal = String(fd.get('expires_at') || '');
    const fields = {
      title: String(fd.get('title')),
      maker: String(fd.get('maker')),
      model: String(fd.get('model')),
      year: Number(fd.get('year')),
      mileage_km: Number(fd.get('mileage_km')),
      price: Number(fd.get('price')),
      body_type: String(fd.get('body_type')) || null,
      transmission: String(fd.get('transmission')) || null,
      fuel: String(fd.get('fuel')) || null,
      color: String(fd.get('color')) || null,
      drivetrain: String(fd.get('drivetrain') || '') || null,
      shaken_until: String(fd.get('shaken_until') || '') || null,
      prefecture: String(fd.get('prefecture')),
      repair_history: fd.get('repair_history') === 'on',
      description: String(fd.get('description')) || null,
      owner_comment: String(fd.get('owner_comment') || '').trim() || null,
      equipment: fd.getAll('equipment').map(String),
      type_code: typeCode.trim() || null,
      vin: String(fd.get('vin') || '').trim() || null,
      // アップロードした動画を優先。なければ動画URL（YouTube など）
      video_url: resolveVideoUrl(String(fd.get('video_upload_url') || ''), String(fd.get('video_url') || '')),
      expires_at: jstInputToIso(expiresVal),
      listing_type: listingType,
      // 個人のダイレクト販売は手数料0円（エスクロー利用時のみ別途）。加盟店（業販）は従来どおり。
      fee_rate: dealerId ? 3.00 : 0,
      // 相場の目安は出品時だけ保存（編集で消さない）
      ...(isEdit ? {} : { ai_price_min: wizardAiMin, ai_price_max: wizardAiMax }),
      ...(dealerId ? {} : { deal_method: dealMethod }),
      // 加盟店の出品なら販売店(B2C)として分類。ダイレクト販売の価格内訳も保存。
      ...(dealerId
        ? {
            dealer_id: dealerId,
            registration_fee: numOrNull(fd.get('registration_fee')),
            recycle_fee: numOrNull(fd.get('recycle_fee')),
            warranty_fee: numOrNull(fd.get('warranty_fee')),
            delivery_fee: numOrNull(fd.get('delivery_fee')),
            misc_fees: numOrNull(fd.get('misc_fees')),
            tax_amount: numOrNull(fd.get('tax_amount')),
            sale_terms: String(fd.get('sale_terms') || '').trim() || null,
          }
        : {}),
    };

    // ── AI出品チェック（1回目の送信時のみ。通信に失敗したらチェックなしで進む）
    let hold = false;
    if (!checkedRef.current) {
      try {
        setProgress('内容を点検中…');
        const r = await withTimeout(async (signal) => {
          const res = await fetch('/api/listings/check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...fields, id: listing?.id, imageCount: images.length, polish: true }),
            signal,
          });
          return res.ok ? ((await res.json()) as { findings: CheckFinding[]; polished: string | null }) : null;
        }, CHECK_WAIT_MS, 'check timeout');
        if (r) {
          if (r.findings.length > 0 || r.polished) {
            setCheck({ findings: r.findings, polished: r.polished });
            setTimeout(() => document.getElementById('ai-check')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
            return false;
          }
        }
      } catch {
        /* チェックできなくても出品は止めない */
      }
    } else {
      hold = !!check?.findings.some((f) => f.level === 'block');
    }
    checkedRef.current = false;
    setProgress(null);
    // 表記：連絡先は自動で伏せ字に
    fields.title = maskContacts(fields.title);
    if (fields.description) fields.description = maskContacts(fields.description);
    if (fields.owner_comment) fields.owner_comment = maskContacts(fields.owner_comment);

    let listingId = listing?.id;

    if (isEdit) {
      const update = (values: Partial<typeof fields>) =>
        withTimeout((signal) => supabase
          .from('listings')
          .update(hold ? { ...values, status: 'draft' } : values)
          .eq('id', listingId!)
          .eq('seller_id', userId)
          .abortSignal(signal), SAVE_WAIT_MS, SAVE_TIMEOUT);
      let { error: upErr } = await update(fields);
      if (upErr && /deal_method/.test(upErr.message ?? '')) {
        // 「取引の方法」の列が未導入の環境でも保存できるように
        ({ error: upErr } = await update(withoutDealMethod(fields)));
      }
      if (upErr) throw upErr;

      // 削除対象の既存画像を DB / Storage から消す
      if (removedIds.length > 0) {
        await withTimeout((signal) => supabase.from('listing_images').delete().in('id', removedIds).abortSignal(signal), SAVE_WAIT_MS, SAVE_TIMEOUT);
        const paths = removedIds
          .map((id) => {
            const img = existingImages.find((x) => x.id === id);
            return img ? pathFromUrl(img.url) : null;
          })
          .filter((p): p is string => !!p);
        if (paths.length > 0) await withTimeout(() => supabase.storage.from('listing-images').remove(paths), SAVE_WAIT_MS, SAVE_TIMEOUT).catch(() => {});
      }
    } else {
      const newId = (newIdRef.current ??= newUuid());
      const row = { seller_id: userId, status: hold ? 'draft' : 'active' };
      const insert = (values: Partial<typeof fields>) =>
        withTimeout((signal) => supabase.from('listings').insert({ id: newId, ...row, ...values }).abortSignal(signal), SAVE_WAIT_MS, SAVE_TIMEOUT);
      let values: Partial<typeof fields> = fields;
      let { error: insErr } = await insert(values);
      if (insErr && /deal_method/.test(insErr.message ?? '')) {
        values = withoutDealMethod(fields);
        ({ error: insErr } = await insert(values));
      }
      if (insErr?.code === '23505' && /listings_pkey/.test(insErr.message ?? '')) {
        // 前回の保存が、応答だけ届かずに済んでいた。同じ出品を、いまの入力内容に合わせる
        ({ error: insErr } = await withTimeout((signal) => supabase
          .from('listings')
          .update({ ...row, ...values })
          .eq('id', newId)
          .eq('seller_id', userId)
          .abortSignal(signal), SAVE_WAIT_MS, SAVE_TIMEOUT));
      }
      if (insErr) throw insErr;
      listingId = newId;
      // フォロワーに通知（fire-and-forget）。本部確認中は公開しないので通知しない。
      if (!hold) fetch('/api/notify/new-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId }),
      }).catch(() => {});
    }

    // ガイド順（フロント→リア→…→その他）に並べて保存。
    // 既存は sort_order / caption を更新、新規はアップロード後に INSERT。
    // 出品本体はこの時点で作成済み。画像の保存で個別に失敗しても、
    // 出品そのものを「失敗」にしない（査定からの引き継ぎ画像など）。失敗は件数だけ記録。
    const ordered = [...images].sort((a, b) => guideIndex(a.caption) - guideIndex(b.caption));
    let imageErrors = 0;
    for (let sortOrder = 0; sortOrder < ordered.length; sortOrder++) {
      setProgress(`写真を保存中… ${sortOrder + 1}/${ordered.length}枚`);
      try {
        await withTimeout((signal) => saveImage(ordered[sortOrder], sortOrder, signal), PHOTO_WAIT_MS, 'photo timeout');
      } catch (imgErr) {
        // eslint-disable-next-line no-console
        console.error('[listing image save failed]', imgErr);
        if (imgErr instanceof TimeoutError) {
          // 通信が止まっている。残りも1枚ずつ待たせず、編集画面で追加してもらう
          imageErrors += ordered.length - sortOrder;
          break;
        }
        imageErrors += 1;
      }
    }
    setProgress(null);

    async function saveImage(img: ImageItem, sortOrder: number, signal: AbortSignal) {
      if (img.dbId) {
        const { error: imgErr } = await supabase
          .from('listing_images')
          .update({ sort_order: sortOrder, caption: img.caption ?? null })
          .eq('id', img.dbId)
          .abortSignal(signal);
        if (imgErr) throw imgErr;
        return;
      }
      let url = img.url; // 査定から引き継いだ既存URLはそのまま登録（再アップロード不要）
      if (img.file) {
        const file = await compressImage(img.file);
        const path = `${userId}/${listingId}/${Date.now()}-${sortOrder}.jpg`;
        const { error: stErr } = await supabase.storage
          .from('listing-images')
          .upload(path, file, { cacheControl: '3600', upsert: false, contentType: 'image/jpeg' });
        if (stErr) throw stErr;
        url = supabase.storage.from('listing-images').getPublicUrl(path).data.publicUrl;
      } else if (!img.carried || !url) {
        return;
      }
      signal.throwIfAborted(); // 時間切れのあとに届いた写真は登録しない（編集画面で足した写真と二重になるため）
      const { error: imgErr } = await supabase
        .from('listing_images')
        .insert({ listing_id: listingId, url, sort_order: sortOrder, caption: img.caption ?? null })
        .abortSignal(signal);
      if (imgErr) throw imgErr;
    }

    // 査定から作成した場合は、その査定を「出品済み」に紐付け（ベストエフォート）
    if (fromAppraisalId && !isEdit && listingId) {
      fetch('/api/appraisal/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appraisalId: fromAppraisalId, listingId }),
      }).catch(() => {});
    }

    if (draftKey) await clearPhotoDraft(draftKey).catch(() => {});
    clearVideoDraft(videoDraftKey);
    // 編集で動画を差し替え・削除したら、前にアップロードしていた動画ファイルを消す（本人のものだけ）
    const oldVideoPath = isEdit ? ownVideoPath(listing?.video_url, userId) : null;
    if (oldVideoPath && fields.video_url !== listing?.video_url) {
      await withTimeout(() => supabase.storage.from(VIDEO_BUCKET).remove([oldVideoPath]), 10_000, 'video remove timeout').catch(() => {});
    }
    if (imageErrors > 0) {
      // 出品は保存済み。編集画面を開き直して、足りない写真を追加してもらう
      // （この画面のまま送り直すと写真や出品が二重になるため、読み込み直す）
      const href = `/listings/${listingId}/edit?photo_failed=${imageErrors}${hold ? '&held=1' : ''}`;
      setSavedHref(href);
      window.location.assign(href);
      return true;
    }
    const href = hold ? '/dashboard/listings?held=1' : `/listings/${listingId}`;
    setSavedHref(href);
    router.push(href);
    router.refresh();
    return true;
  }

  // 保存が済んだのに画面が切り替わらないときは、読み込み直して開く（切り替われば、この画面ごと消えて動かない）
  useEffect(() => {
    if (!savedHref) return;
    const t = setTimeout(() => window.location.assign(savedHref), 8000);
    return () => clearTimeout(t);
  }, [savedHref]);

  // いまの値（以前の一覧で登録したメーカー・車種）は一覧になくても選択肢に残す
  const makers = formMakers(maker);
  const models = formModels(maker, listing && maker === listing.maker ? listing.model : null, extraModels);
  const freeModel = !!maker && (otherModel || models.length === 0 || (!!modelVal && !models.includes(modelVal)));

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-6">
      {/* 画像：1画面1カットの撮影フロー → 9枚の確認一覧 */}
      <div ref={photoSectionRef} className="card scroll-mt-24 p-4 sm:p-5" id="listing-photos">
        <div className="mb-3 flex items-center gap-2">
          <Camera className="h-4 w-4 text-navy-500" aria-hidden="true" />
          <h2 className="label mb-0">車両写真</h2>
          <span className="text-xs text-slate-500">{isEdit ? '9カット' : 'フロント・リアは必須'}</span>
        </div>

        {draftReady ? (
          <PhotoStepFlow
            images={images}
            status={slotStatus}
            nav={photoNav}
            onNavigate={setPhotoNav}
            onSetPhoto={setSlotFile}
            onRemovePhoto={removeByKey}
            onSetStatus={(label, st) => setSlotStatus((prev) => ({ ...prev, [label]: st }))}
            onContinue={continueToForm}
            requireFrontRear={!isEdit}
            showMissingAlert={photoMissingAlert}
            restoredCount={restoredCount}
            onDiscardDraft={discardDraft}
            draftEnabled={!!draftKey}
          />
        ) : (
          <p className="flex min-h-[200px] items-center justify-center gap-2 text-sm text-slate-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            保存した写真を読み込み中…
          </p>
        )}

        {/* その他の写真（自由）：一覧の画面、または既に追加済みのときに表示 */}
        {(photoNav.view === 'summary' || images.some((im) => guideIndex(im.caption) >= 100)) && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-2 text-sm font-bold text-slate-600">その他の写真（自由・任意）</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {images
              .filter((im) => guideIndex(im.caption) >= 100)
              .map((img) => (
                <div
                  key={img.key}
                  className="relative aspect-square overflow-hidden rounded-lg border border-slate-200"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="その他の写真" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeByKey(img.key)}
                    className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80 focus:outline-none focus:ring-2 focus:ring-white"
                    aria-label="この写真を削除"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            {images.length < 15 && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-slate-500 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-navy-400">
                <ImagePlus className="h-6 w-6" aria-hidden="true" />
                <span className="mt-1 text-xs font-bold">追加</span>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={onPick} aria-label="その他の写真を追加" />
              </label>
            )}
          </div>
        </div>
        )}
      </div>

      {/* 型式・車体番号からAI自動入力 */}
      <div id="listing-details" className="card scroll-mt-24 border-navy-100 bg-navy-50/40 p-5">
        <div className="mb-1 flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-navy-500" />
          <label className="label mb-0">かんたん入力（型式・車体番号から下書き）</label>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          型式やグレードを入れて「自動入力」を押すと、メーカー・車種・年式をもとに<strong>よくある仕様・装備をAIが推定</strong>して下書きします（要確認・修正可）。
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">型式（任意）</label>
            <input
              name="type_code"
              value={typeCode}
              onChange={(e) => setTypeCode(e.target.value)}
              className="input font-mono uppercase"
              placeholder="例）DBA-GK3"
            />
          </div>
          <div>
            <label className="label">グレード（任意）</label>
            <input
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="input"
              placeholder="例）13G・Fパッケージ"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={autofillFromCode}
          disabled={autoLoading || (!maker && !modelVal && !typeCode)}
          className="btn-outline mt-3 w-full disabled:opacity-50"
        >
          {autoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          {autoLoading ? 'AIが推定中…' : '仕様・装備を自動入力（AI推定）'}
        </button>
        {autoNote && <p className="mt-2 rounded-lg bg-white/70 p-2 text-xs font-bold text-navy-700">{autoNote}</p>}
        <p className="mt-2 text-[11px] text-slate-400">※ 車体番号だけから正確な装備特定はできません。表示は推定です。必ずご確認ください。</p>
      </div>

      {/* 基本情報 */}
      <div className="card space-y-4 p-5">
        <div>
          <label className="label">タイトル *</label>
          <input
            name="title"
            required
            defaultValue={listing?.title}
            className="input"
            placeholder="例：車検2年付き ワンオーナー 禁煙車"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">メーカー *</label>
            <select
              name="maker"
              required
              className="input"
              value={maker}
              onChange={(e) => { setMaker(e.target.value); setModelVal(''); setOtherModel(false); }}
            >
              <option value="">選択してください</option>
              {makers.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">モデル *</label>
            <select
              name={freeModel ? undefined : 'model'}
              aria-label="モデル"
              required
              className="input"
              disabled={!maker}
              value={freeModel ? OTHER_MODEL : modelVal}
              onChange={(e) => {
                const other = e.target.value === OTHER_MODEL;
                setOtherModel(other);
                setModelVal(other ? '' : e.target.value);
              }}
            >
              <option value="">{maker ? '選択してください' : '先にメーカーを選択'}</option>
              {models.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
              {maker && <option value={OTHER_MODEL}>その他（一覧にない）</option>}
            </select>
            {freeModel && (
              <input
                name="model"
                required
                aria-label="モデル（車種名）"
                value={modelVal}
                onChange={(e) => { setOtherModel(true); setModelVal(e.target.value); }}
                className="input mt-2"
                placeholder="車種名を入力"
              />
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">年式 *</label>
            <YenInput
              name="year"
              noun="年式"
              unit="年"
              grouping={false}
              required
              min={1980}
              max={CURRENT_YEAR}
              value={year}
              onChange={setYear}
              placeholder="例：2014"
              aria-label="年式（西暦）"
            />
          </div>
          <div>
            <label className="label">走行距離(km) *</label>
            <YenInput
              name="mileage_km"
              noun="走行距離"
              unit="km"
              required
              min={0}
              value={mileageKm}
              onChange={setMileageKm}
              placeholder="例：50,000"
              aria-label="走行距離（km）"
            />
          </div>
          <div>
            <label className="label">価格(円) *</label>
            {wizardAiMin && wizardAiMax && (
              <p className="mb-1 text-xs text-slate-400">
                🤖 AI推定: {formatYen(wizardAiMin)} 〜 {formatYen(wizardAiMax)}
              </p>
            )}
            <YenInput name="price" required min={1} value={price} onChange={setPrice} placeholder="1,500,000" aria-label="価格（円）" />
            <PriceGuide
              maker={maker}
              model={modelVal}
              year={year}
              onApply={setPrice}
            />
            {dealerId && <p className="mt-1 text-xs text-slate-400">※ ここは「車両本体価格」です。諸費用は下記に入力してください。</p>}
          </div>
        </div>

        {/* ダイレクト販売の価格内訳（加盟店のみ） */}
        {dealerId && (
          <div className="rounded-xl border border-navy-100 bg-navy-50/40 p-4">
            <p className="mb-1 font-bold text-navy-700">ダイレクト販売の価格内訳（任意）</p>
            <p className="mb-3 text-xs text-slate-500">
              入力すると車両ページに「お支払い総額」として表示されます。税務判断はシステムでは行いません。
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ['registration_fee', '登録費用'],
                ['recycle_fee', 'リサイクル料金'],
                ['warranty_fee', '保証料'],
                ['delivery_fee', '納車費用'],
                ['misc_fees', '諸費用（その他）'],
                ['tax_amount', 'うち消費税（表示用）'],
              ] as const).map(([key, label]) => (
                <div key={key}>
                  <label className="label">{label}（円）</label>
                  <YenInput name={key} defaultValue={(listing as unknown as Record<string, number | null>)?.[key]} placeholder="0" aria-label={`${label}（円）`} />
                </div>
              ))}
            </div>
            <div className="mt-3">
              <label className="label">販売条件（保証内容・納車条件など）</label>
              <textarea
                name="sale_terms"
                rows={2}
                defaultValue={(listing as unknown as Record<string, string | null>)?.sale_terms ?? undefined}
                className="input"
                placeholder="例）1年保証付き。県外納車は別途ご相談。"
              />
            </div>
          </div>
        )}

        {/* 取引の方法（個人の出品のみ）：直接やりとり（0円）／エスクロー（規定の手数料）／相談 */}
        {!dealerId && (
          <fieldset>
            <legend className="label">取引の方法</legend>
            <div className="grid gap-2">
              {DEAL_METHODS.map((d) => (
                <label key={d.value} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 transition ${dealMethod === d.value ? 'border-navy-500 bg-navy-50' : 'border-slate-200 bg-white hover:border-navy-200'}`}>
                  <input type="radio" name="deal_method" value={d.value} checked={dealMethod === d.value} onChange={() => setDealMethod(d.value)} className="mt-1 h-4 w-4 accent-[#0F766E]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-navy-800">{d.title}</span>
                    <span className="block text-xs leading-relaxed text-slate-500">{d.note}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-400">車のページで、買い手にこの取引の方法を表示します。</p>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">ボディタイプ</label>
            <select name="body_type" className="input" defaultValue={listing?.body_type ?? initial?.body_type ?? ''}>
              <option value="">指定なし</option>
              {BODY_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label className="label">ミッション</label>
            <select name="transmission" className="input" defaultValue={listing?.transmission ?? initial?.transmission ?? ''}>
              <option value="">指定なし</option>
              {TRANSMISSIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">燃料</label>
            <select name="fuel" className="input" defaultValue={listing?.fuel ?? initial?.fuel ?? ''}>
              <option value="">指定なし</option>
              {FUELS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">駆動方式</label>
            <select name="drivetrain" className="input" defaultValue={(listing as unknown as { drivetrain?: string } | undefined)?.drivetrain ?? ''}>
              <option value="">指定なし</option>
              {DRIVETRAINS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="label">車検満了日</label>
            <input
              name="shaken_until"
              type="date"
              className="input"
              defaultValue={(listing as unknown as { shaken_until?: string } | undefined)?.shaken_until ?? ''}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">カラー</label>
            <input
              name="color"
              list="color-suggestions"
              className="input"
              defaultValue={listing?.color ?? initial?.color ?? ''}
              placeholder="ホワイト"
            />
            <datalist id="color-suggestions">
              {COLORS.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
          <div>
            <label className="label">地域 *</label>
            <select name="prefecture" required className="input" defaultValue={listing?.prefecture ?? initial?.prefecture ?? ''}>
              <option value="">選択してください</option>
              {PREFECTURES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <input
            type="checkbox"
            name="repair_history"
            defaultChecked={listing?.repair_history ?? initial?.repair_history}
            className="h-4 w-4 rounded border-slate-300"
          />
          修復歴あり
        </label>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="label mb-0">説明・コメント</label>
            <AiDescriptionButton
              maker={maker}
              model={modelVal}
              year={year ?? undefined}
              mileage_km={mileageKm ?? undefined}
              condition="普通"
              currentText={description}
              onGenerated={(s) => setDescription(s)}
            />
          </div>
          <textarea
            name="description"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input"
            placeholder="装備・整備履歴・キズの状態・受け渡し方法など"
          />
        </div>

        {/* オーナーからのひとこと（アピール・AI添削つき） */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="label mb-0">オーナーからのひとこと（アピール・任意）</label>
            <AiDescriptionButton
              kind="owner"
              showGenerate={false}
              currentText={ownerComment}
              onGenerated={(s) => setOwnerComment(s)}
            />
          </div>
          <textarea
            name="owner_comment"
            rows={3}
            value={ownerComment}
            onChange={(e) => setOwnerComment(e.target.value)}
            className="input"
            placeholder="例）新車から大切に乗ってきた一台です。高速も街乗りも燃費がよく、気に入っていました。次のオーナーにも可愛がってほしいです。"
          />
          <p className="mt-0.5 text-xs text-slate-400">
            そのまま投稿もOK。少し書いて<strong>「AIで添削」</strong>を押すと、オーナー目線のまま魅力的な文章に整えます（事実は変えません）。車両詳細にお名前とともに表示されます。
          </p>
        </div>

        {/* 装備・オプション（アピールポイント） */}
        <div>
          <label className="label">装備・オプション（当てはまるものを選択）</label>
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            {EQUIPMENT_GROUPS.map((grp) => (
              <div key={grp.group}>
                <p className="mb-1.5 text-xs font-bold text-slate-500">{grp.group}</p>
                <div className="flex flex-wrap gap-1.5">
                  {grp.items.map((item) => (
                    <label key={item} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 has-[:checked]:border-navy-400 has-[:checked]:bg-navy-50 has-[:checked]:text-navy-700">
                      <input
                        type="checkbox"
                        name="equipment"
                        value={item}
                        defaultChecked={ownedEquipment.has(item)}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      {item}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">選んだ装備は車両詳細に「装備・オプション」バッジとして表示されます。</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">VIN（車台番号）</label>
            <input
              name="vin"
              className="input font-mono uppercase tracking-wider"
              defaultValue={listing?.vin ?? initial?.vin ?? ''}
              placeholder="JTEBx3FJ900XXXXXX"
              maxLength={17}
            />
            <p className="mt-0.5 text-xs text-slate-400">入力すると、出品ページに車台番号が表示されます</p>
          </div>
        </div>

        <VideoUploadField
          userId={userId}
          savedUrl={listing?.video_url ?? null}
          draftKey={videoDraftKey}
          onBusyChange={setVideoUploading}
        />

        <div>
          <label className="label">出品期限（日本時間）</label>
          <input
            name="expires_at"
            type="datetime-local"
            className="input"
            defaultValue={isoToJstInput(listing?.expires_at)}
          />
          <p className="mt-0.5 text-xs text-slate-400">設定すると期限後に自動的に非表示になります（空欄は無期限）</p>
        </div>
      </div>

      {check && (
        <AiCheckPanel
          findings={check.findings}
          polished={check.polished}
          currentDescription={description}
          onUsePolished={(t) => { setDescription(t); setCheck((c) => (c ? { ...c, polished: null } : c)); }}
          onBack={() => { setCheck(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          onProceed={() => { checkedRef.current = true; formRef.current?.requestSubmit(); }}
          submitting={submitting}
          isEdit={isEdit}
        />
      )}

      {savedHref && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-700">
          保存しました。ページを開いています…{' '}
          <a href={savedHref} className="underline">開かないときはこちら</a>
        </p>
      )}

      {error && <p id="listing-error" role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => router.back()} className="btn-outline">
          キャンセル
        </button>
        <button type="submit" disabled={submitting || videoUploading} className="btn-accent px-8">
          {(submitting || videoUploading) && <Loader2 className="h-4 w-4 animate-spin" />}
          {savedHref ? '保存しました' : submitting ? progress ?? '保存中…' : videoUploading ? '動画をアップロード中…' : isEdit ? '変更を保存する' : 'この内容で出品する'}
        </button>
      </div>
    </form>
  );
}

const LEVEL_CLASS: Record<CheckLevel, string> = {
  block: 'bg-red-100 text-red-700',
  ask: 'bg-amber-100 text-amber-800',
  fix: 'bg-sky-100 text-sky-700',
};

function AiCheckPanel({
  findings, polished, currentDescription, onUsePolished, onBack, onProceed, submitting, isEdit,
}: {
  findings: CheckFinding[];
  polished: string | null;
  currentDescription: string;
  onUsePolished: (t: string) => void;
  onBack: () => void;
  onProceed: () => void;
  submitting: boolean;
  isEdit: boolean;
}) {
  const hasBlock = findings.some((f) => f.level === 'block');
  return (
    <section id="ai-check" className="rounded-2xl border-2 border-accent-300 bg-accent-50/40 p-4">
      <p className="flex items-center gap-1.5 font-black text-navy-700">
        <Wand2 className="h-4 w-4 text-accent-600" />AI出品チェック
      </p>
      <p className="mt-1 text-xs text-slate-600">
        出品の前に内容を点検しました。表記は自動で直します。価格・走行距離などの事実は、正しければそのままで大丈夫です。
      </p>

      {findings.length > 0 && (
        <ul className="mt-3 space-y-2">
          {findings.map((f) => (
            <li key={f.code} className="rounded-xl bg-white p-3 text-sm">
              <span className={`badge mr-2 ${LEVEL_CLASS[f.level]}`}>{LEVEL_LABEL[f.level]}</span>
              <b>{f.title}</b>
              <p className="mt-1 text-slate-600">{f.detail}</p>
            </li>
          ))}
        </ul>
      )}

      {polished && (
        <div className="mt-3 rounded-xl bg-white p-3 text-sm">
          <p className="font-bold">説明文の表記を整えた案（事実は変えていません）</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold text-slate-400">いまの文</p>
              <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-slate-600">{currentDescription}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-accent-700">整えた案</p>
              <p className="whitespace-pre-wrap rounded-lg bg-accent-50 p-2">{polished}</p>
            </div>
          </div>
          <button type="button" onClick={() => onUsePolished(polished)} className="btn-outline mt-2 text-xs">
            <Check className="h-3.5 w-3.5" />この文に置き換える
          </button>
        </div>
      )}

      {hasBlock && (
        <p className="mt-3 rounded-lg bg-red-50 p-2 text-xs font-bold text-red-700">
          「本部確認」の項目があるため、このまま進むと本部が確認するまで非公開になります。入力ミスなら「戻って直す」を押してください。
        </p>
      )}

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onBack} className="btn-outline">戻って直す</button>
        <button type="button" onClick={onProceed} disabled={submitting} className="btn-accent">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {hasBlock ? '本部の確認にまわして保存する' : isEdit ? 'このまま保存する' : 'このまま出品する'}
        </button>
      </div>
    </section>
  );
}
