"use client";

import * as React from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, Phone, Send, X } from "lucide-react";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import {
  INDIAN_LOCATIONS,
  MAX_ENQUIRY_MESSAGE_CHARS,
  normalizeIndianMobile,
  storageCostPerQuintal,
  submitEnquiry,
} from "@/lib/data";
import type { Warehouse, WarehouseEnquiryRecord } from "@/lib/types";
import {
  Button,
  CropCombobox,
  DemoDataChip,
  Glass,
  Input,
  Label,
  LastUpdated,
  VerifiedBadge,
} from "@/components/ui";

export interface WarehouseDetailDrawerProps {
  t: TranslationDictionary;
  locale: Locale;
  warehouse: Warehouse | null;
  defaultCropId: string;
  onClose: () => void;
  onEnquirySubmitted: (record: WarehouseEnquiryRecord) => void;
}

export function WarehouseDetailDrawer({
  t,
  locale,
  warehouse,
  defaultCropId,
  onClose,
  onEnquirySubmitted,
}: WarehouseDetailDrawerProps) {
  const wp = t.warehousePage;
  const auth = useAuthSession();
  const isAuthenticated = auth.status === "authenticated";

  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [crop, setCrop] = React.useState(defaultCropId);
  const [quantity, setQuantity] = React.useState("20");
  const [duration, setDuration] = React.useState("2");
  const [message, setMessage] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const locationText = React.useMemo(() => {
    if (!warehouse) return "";
    const st = INDIAN_LOCATIONS.find(
      (s) => s.code.toLowerCase() === warehouse.state.toLowerCase()
    );
    const dt = st?.districts.find(
      (d) => d.code.toLowerCase() === warehouse.district.toLowerCase()
    );
    return st && dt
      ? locale === "hi"
        ? `${dt.nameHi}, ${st.nameHi}`
        : `${dt.nameEn}, ${st.nameEn}`
      : `${warehouse.district}, ${warehouse.state}`;
  }, [warehouse, locale]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warehouse || submitting) return;

    if (!isAuthenticated) {
      setErrorMsg(wp.validationSignIn);
      return;
    }
    if (!name.trim()) {
      setErrorMsg(wp.validationName);
      return;
    }
    const cleanPhone = normalizeIndianMobile(phone);
    if (!cleanPhone) {
      setErrorMsg(wp.validationPhone);
      return;
    }
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setErrorMsg(wp.validationQuantity);
      return;
    }
    const durNum = Number(duration);
    if (!Number.isFinite(durNum) || durNum < 1) {
      setErrorMsg(wp.validationDuration);
      return;
    }
    if (message.trim().length > MAX_ENQUIRY_MESSAGE_CHARS) {
      setErrorMsg(wp.validationMessageLength);
      return;
    }
    if (!consent) {
      setErrorMsg(wp.validationConsent);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await submitEnquiry({
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        name: name.trim(),
        phone: cleanPhone,
        crop,
        quantityQtl: qtyNum,
        durationMonths: durNum,
        message: message.trim() || undefined,
        consentGiven: true,
      });
      setName("");
      setPhone("");
      setMessage("");
      setConsent(false);
      onEnquirySubmitted(res.record);
      onClose();
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : "";
      if (code === "auth_required") {
        setErrorMsg(wp.validationSignIn);
      } else if (code === "message_too_long" || code === "MESSAGE_TOO_LONG") {
        setErrorMsg(wp.validationMessageLength);
      } else {
        setErrorMsg(wp.errorLoadMessage);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open={Boolean(warehouse)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-3 bottom-3 top-auto z-50 max-h-[88dvh] overflow-y-auto rounded-[24px] p-0 focus:outline-none sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-4 sm:w-full sm:max-w-lg"
        >
          {warehouse && (
            <Glass variant="frost" className="flex flex-col gap-4 p-5 sm:p-6">
              {/* Top header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">{wp.drawerTitle}</p>
                  <Dialog.Title className="mt-1 font-display text-xl font-extrabold text-ink">
                    {warehouse.name}
                  </Dialog.Title>
                  <p className="mt-0.5 text-sm text-ink-muted">
                    {locationText}
                  </p>
                </div>

                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label={wp.closeDrawerAria}
                    className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/15 bg-white/80 text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    <X className="h-5 w-5" strokeWidth={1.6} />
                  </button>
                </Dialog.Close>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {warehouse.wdraRegistered === true && (
                  <VerifiedBadge label={wp.wdraTag} />
                )}
                {warehouse.demo && (
                  <DemoDataChip label={t.foundation.demoChip} />
                )}
                <LastUpdated
                  prefix={t.foundation.lastUpdatedPrefix}
                  timestamp={warehouse.fetchedAt}
                />
              </div>

              {/* All metadata fields */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-ink/12 bg-white/70 p-4 text-sm">
                <div>
                  <p className="text-xs text-ink-muted">{wp.capacityLabel}</p>
                  <p className="font-bold tabular-nums text-ink">
                    {warehouse.capacity.toLocaleString("en-IN")} {wp.capacityUnit}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">{wp.pricePerTonLabel}</p>
                  <p className="font-bold tabular-nums text-ink">
                    ₹{warehouse.pricePerTon.toLocaleString("en-IN")}/ton
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">
                    {wp.pricePerMonthLabel}
                  </p>
                  <p className="font-bold tabular-nums text-ink">
                    ₹{warehouse.pricePerMonth.toLocaleString("en-IN")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">{wp.pricePerYearLabel}</p>
                  <p className="font-bold tabular-nums text-ink">
                    ₹{warehouse.pricePerYear.toLocaleString("en-IN")}
                  </p>
                </div>
                {warehouse.contactPhone && (
                  <div className="col-span-2 flex items-center gap-2 border-t border-ink/10 pt-2">
                    <Phone className="h-4 w-4 text-ink" strokeWidth={1.5} />
                    <span className="text-xs text-ink-muted">
                      {wp.contactLabel}:
                    </span>
                    <span className="font-semibold text-ink">
                      {warehouse.contactPhone}
                    </span>
                  </div>
                )}
                <p className="col-span-2 text-xs text-ink-muted">
                  {wp.sourcePrefix} {warehouse.source}
                </p>
              </div>

              <p className="rounded-xl border border-ink/12 bg-blue-soft/45 px-3 py-2 text-xs font-semibold text-ink">
                {wp.perQuintalHelper.replace(
                  "{rate}",
                  String(storageCostPerQuintal(warehouse.pricePerTon))
                )}
              </p>

              <p className="text-xs font-semibold text-ink">
                {wp.directoryOnlyNotice}
              </p>

              {/* Enquiry Form */}
              <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-3 border-t border-ink/12 pt-4"
              >
                <h3 className="font-display text-base font-bold text-ink">
                  {wp.enquiryTitle}
                </h3>

                {!isAuthenticated && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/15 bg-blue-soft/60 px-3.5 py-2.5 text-xs font-semibold text-ink">
                    <span>{wp.validationSignIn}</span>
                    <Link
                      href="/login?next=/warehouse"
                      className="rounded-full border border-ink bg-white px-3 py-1 font-bold text-ink hover:bg-blue-soft"
                    >
                      {t.foundation.aiSignInCta}
                    </Link>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-2xl border border-warn/45 bg-white/90 px-3 py-2 text-xs font-semibold text-warn"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="wh-enquiry-name">{wp.nameLabel}</Label>
                    <Input
                      id="wh-enquiry-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={wp.namePlaceholder}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor="wh-enquiry-phone">{wp.phoneLabel}</Label>
                    <Input
                      id="wh-enquiry-phone"
                      type="tel"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={wp.phonePlaceholder}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label>{wp.cropLabel}</Label>
                    <CropCombobox
                      ariaLabel={wp.cropLabel}
                      value={crop}
                      onChange={(val) => {
                        if (val) setCrop(val);
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="wh-enquiry-qty">{wp.quantityLabel}</Label>
                      <Input
                        id="wh-enquiry-qty"
                        type="number"
                        min="1"
                        step="1"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="wh-enquiry-dur">{wp.durationLabel}</Label>
                      <Input
                        id="wh-enquiry-dur"
                        type="number"
                        min="1"
                        step="1"
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="wh-enquiry-msg">{wp.messageLabel}</Label>
                    <span className="text-[11px] font-semibold tabular-nums text-ink-muted">
                      {message.trim().length}/{MAX_ENQUIRY_MESSAGE_CHARS}
                    </span>
                  </div>
                  <textarea
                    id="wh-enquiry-msg"
                    rows={3}
                    maxLength={MAX_ENQUIRY_MESSAGE_CHARS}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={wp.messagePlaceholder}
                    className="w-full rounded-[16px] border border-ink/18 bg-white/80 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-2xl border border-ink/12 bg-white/65 p-3 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#08090B]"
                  />
                  <span className="leading-snug font-medium">
                    {wp.consentLabel}
                  </span>
                </label>

                <Button type="submit" variant="primary" loading={submitting}>
                  <Send className="h-4 w-4" strokeWidth={1.5} />
                  <span>{wp.submitEnquiryBtn}</span>
                </Button>
              </form>
            </Glass>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
