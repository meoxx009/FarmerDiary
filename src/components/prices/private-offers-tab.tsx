"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import type { PricesDataPayload } from "@/hooks/use-prices-data";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { listCrops } from "@/lib/data";
import { db, type BuyerInterestRecord, type BuyerType } from "@/lib/dexie";
import {
  Button,
  DemoDataChip,
  EmptyState,
  Glass,
  Input,
  Label,
  SelectField,
} from "@/components/ui";

export function PrivateOffersTab({
  data,
  locale,
  t,
}: {
  data: PricesDataPayload;
  locale: Locale;
  t: TranslationDictionary;
}) {
  const pb = t.pricesPage.privateBoard;
  const crops = listCrops();

  const [name, setName] = React.useState("");
  const [buyerType, setBuyerType] = React.useState<BuyerType>("fpo");
  const [cropId, setCropId] = React.useState(data.crop.id);
  const [phone, setPhone] = React.useState("");
  const [formError, setFormError] = React.useState(false);
  const [toastVisible, setToastVisible] = React.useState(false);
  const [savedList, setSavedList] = React.useState<
    ReadonlyArray<BuyerInterestRecord>
  >(data.localInterests);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    if (cleanName.length < 2 || cleanPhone.replace(/\D/g, "").length < 10) {
      setFormError(true);
      return;
    }

    setFormError(false);
    const entry: BuyerInterestRecord = {
      id: `bi-${Date.now()}`,
      name: cleanName,
      type: buyerType,
      crop: cropId,
      phone: cleanPhone,
      createdAt: new Date().toISOString(),
    };

    await db.buyerInterests.put(entry).catch(() => undefined);
    setSavedList((prev) => [entry, ...prev]);
    setName("");
    setPhone("");
    setToastVisible(true);
    window.setTimeout(() => setToastVisible(false), 4500);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Verified Buyer Offer Board — MVP Empty State */}
      <Glass
        variant="frost"
        diaryLines
        className="flex flex-col gap-4 p-6 lg:col-span-6"
      >
        <div>
          <h2 className="font-display text-xl font-extrabold text-ink">
            {pb.title}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{pb.subtitle}</p>
        </div>

        <EmptyState icon={ShieldCheck} message={pb.emptyText} />

        {savedList.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-ink/12 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{pb.savedListTitle}</p>
              <DemoDataChip label={t.foundation.demoChip} />
            </div>
            {savedList.map((item) => (
              <Glass
                key={item.id}
                variant="clear"
                className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
              >
                <span className="font-semibold text-ink">{item.name}</span>
                <span className="text-xs text-ink-muted">
                  {pb.types[item.type]} • {item.crop}
                </span>
              </Glass>
            ))}
          </div>
        )}
      </Glass>

      {/* Buyer? Register interest Form */}
      <Glass variant="blue" className="flex flex-col gap-4 p-6 lg:col-span-6">
        <h2 className="font-display text-xl font-extrabold text-ink">
          {pb.formTitle}
        </h2>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="buyer-name">{pb.nameLabel}</Label>
            <Input
              id="buyer-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={pb.namePlaceholder}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>{pb.typeLabel}</Label>
              <SelectField
                ariaLabel={pb.typeLabel}
                value={buyerType}
                onValueChange={(v) => setBuyerType(v as BuyerType)}
                options={[
                  { value: "fpo", label: pb.types.fpo },
                  { value: "mill", label: pb.types.mill },
                  { value: "trader", label: pb.types.trader },
                  { value: "corporate", label: pb.types.corporate },
                ]}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>{pb.cropLabel}</Label>
              <SelectField
                ariaLabel={pb.cropLabel}
                value={cropId}
                onValueChange={setCropId}
                options={crops.map((c) => ({
                  value: c.id,
                  label: locale === "hi" ? c.nameHi : c.nameEn,
                }))}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="buyer-phone">{pb.phoneLabel}</Label>
            <Input
              id="buyer-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={pb.phonePlaceholder}
            />
          </div>

          {formError && (
            <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warn" strokeWidth={1.5} />
              <span>{pb.validationError}</span>
            </p>
          )}

          <Button type="submit" variant="primary" className="w-fit">
            {pb.submitBtn}
          </Button>
        </form>

        {toastVisible && (
          <div
            role="status"
            aria-live="polite"
            className="glass-ink flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium text-white"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-lime" strokeWidth={1.5} />
            <span>{pb.demoToast}</span>
          </div>
        )}
      </Glass>
    </div>
  );
}
