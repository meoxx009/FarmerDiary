"use client";

import * as React from "react";
import { HelpCircle } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { TranslationDictionary } from "@/i18n/types";
import {
  AIDisclaimer,
  Button,
  Chip,
  ConfidenceBadge,
  DemoDataChip,
  FileDropzone,
  Glass,
  Input,
  Label,
  LastUpdated,
  SegmentedControl,
  SelectField,
  Stepper,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  VerifiedBadge,
} from "@/components/ui";

export function InteractiveSections({ t }: { t: TranslationDictionary }) {
  const d = t.design;
  const prefersReduced = useReducedMotion();

  const [distanceKm, setDistanceKm] = React.useState("35");
  const [selectedCrop, setSelectedCrop] = React.useState("wheat");
  const [quintals, setQuintals] = React.useState(18);
  const [horizon, setHorizon] = React.useState<"7d" | "1m" | "6m">("7d");
  const [locationConsent, setLocationConsent] = React.useState(true);
  const [selectedFile, setSelectedFile] = React.useState<string | null>(null);
  const [activeChip, setActiveChip] = React.useState<"c1" | "c2" | "c3">("c1");
  const [loadingDemo, setLoadingDemo] = React.useState(true);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* 3. Buttons */}
      <Glass variant="frost" className="flex flex-col gap-5 p-6 lg:col-span-6">
        <p className="eyebrow">{d.sections.buttons}</p>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">{d.buttonSamples.primary}</Button>

          <Button variant="secondary" showDot>
            {d.buttonSamples.secondary}
          </Button>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="secondary"
                size="icon"
                aria-label={d.buttonSamples.iconLabel}
              >
                <HelpCircle className="h-5 w-5 text-ink" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{d.buttonSamples.iconLabel}</TooltipContent>
          </Tooltip>

          <Button variant="primary" disabled>
            {d.buttonSamples.disabled}
          </Button>

          <Button
            variant="secondary"
            loading={loadingDemo}
            onClick={() => setLoadingDemo((prev) => !prev)}
          >
            {d.buttonSamples.loading}
          </Button>
        </div>
      </Glass>

      {/* 4. Glass Variants + Hover/Press */}
      <Glass variant="frost" className="flex flex-col gap-5 p-6 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow">{d.sections.glass}</p>
          <span className="glass-ink px-3 py-1 text-xs font-medium">
            {d.glassSamples.inkLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <motion.div
            whileHover={prefersReduced ? undefined : { y: -2 }}
            whileTap={prefersReduced ? undefined : { scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
          >
            <Glass variant="clear" className="flex h-full flex-col gap-2 p-4">
              <span className="eyebrow">glass-clear</span>
              <p className="text-sm text-ink-muted">{t.foundation.clearDesc}</p>
            </Glass>
          </motion.div>

          <motion.div
            whileHover={prefersReduced ? undefined : { y: -2 }}
            whileTap={prefersReduced ? undefined : { scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
          >
            <Glass
              variant="frost"
              diaryLines
              className="flex h-full flex-col gap-2 p-4"
            >
              <span className="eyebrow">glass-frost</span>
              <p className="text-sm text-ink-muted">{t.foundation.frostDesc}</p>
            </Glass>
          </motion.div>

          <motion.div
            whileHover={prefersReduced ? undefined : { y: -2 }}
            whileTap={prefersReduced ? undefined : { scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
          >
            <Glass variant="blue" className="flex h-full flex-col gap-2 p-4">
              <span className="eyebrow">glass-blue</span>
              <p className="text-sm text-ink-muted">{t.foundation.blueDesc}</p>
            </Glass>
          </motion.div>
        </div>

        <p className="text-xs text-ink-muted">
          {d.glassSamples.interactiveHint} {d.glassSamples.pressHint}
        </p>
      </Glass>

      {/* 5. Form Controls */}
      <Glass variant="frost" className="flex flex-col gap-5 p-6 lg:col-span-7">
        <p className="eyebrow">{d.sections.forms}</p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-distance">{d.formSamples.inputLabel}</Label>
            <Input
              id="design-distance"
              type="number"
              min={0}
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              placeholder={d.formSamples.inputPlaceholder}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>{d.formSamples.selectLabel}</Label>
            <SelectField
              ariaLabel={d.formSamples.selectLabel}
              value={selectedCrop}
              onValueChange={setSelectedCrop}
              placeholder={d.formSamples.selectPlaceholder}
              options={[
                { value: "wheat", label: d.formSamples.crops.wheat },
                { value: "soybean", label: d.formSamples.crops.soybean },
                { value: "gram", label: d.formSamples.crops.gram },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>{d.formSamples.stepperLabel}</Label>
            <Stepper
              value={quintals}
              onChange={setQuintals}
              min={1}
              max={500}
              unit={d.formSamples.stepperUnit}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>{d.formSamples.segmentedLabel}</Label>
            <SegmentedControl
              layoutId="design-form-horizon"
              ariaLabel={d.formSamples.segmentedLabel}
              value={horizon}
              onChange={setHorizon}
              options={[
                { value: "7d", label: d.formSamples.periods.d7 },
                { value: "1m", label: d.formSamples.periods.m1 },
                { value: "6m", label: d.formSamples.periods.m6 },
              ]}
            />
          </div>
        </div>

        <Toggle
          checked={locationConsent}
          onCheckedChange={setLocationConsent}
          label={d.formSamples.toggleLabel}
          description={d.formSamples.toggleDesc}
        />

        <FileDropzone
          title={d.formSamples.dropzoneTitle}
          hint={d.formSamples.dropzoneHint}
          browseLabel={d.formSamples.dropzoneBrowse}
          clearLabel={d.formSamples.dropzoneClear}
          selectedFileName={selectedFile}
          onFileSelect={(file) => setSelectedFile(file ? file.name : null)}
        />
      </Glass>

      {/* 6. Chips & Badges + 7. Mandatory AI Disclaimer */}
      <div className="flex flex-col gap-6 lg:col-span-5">
        <Glass variant="frost" className="flex flex-col gap-4 p-6">
          <p className="eyebrow">{d.sections.chipsBadges}</p>

          <div className="flex flex-wrap gap-2">
            <Chip
              selected={activeChip === "c1"}
              onClick={() => setActiveChip("c1")}
            >
              {d.badgeSamples.chipCrop1}
            </Chip>
            <Chip
              selected={activeChip === "c2"}
              onClick={() => setActiveChip("c2")}
            >
              {d.badgeSamples.chipCrop2}
            </Chip>
            <Chip
              selected={activeChip === "c3"}
              onClick={() => setActiveChip("c3")}
            >
              {d.badgeSamples.chipCrop3}
            </Chip>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-ink/12 pt-4">
            <ConfidenceBadge level="High" label={d.badgeSamples.high} />
            <ConfidenceBadge level="Medium" label={d.badgeSamples.medium} />
            <ConfidenceBadge level="Low" label={d.badgeSamples.low} />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-ink/12 pt-4">
            <DemoDataChip label={d.badgeSamples.demo} />
            <VerifiedBadge label={d.badgeSamples.verified} />
          </div>

          <LastUpdated
            prefix={d.badgeSamples.lastUpdatedPrefix}
            timestamp={d.badgeSamples.sampleTimestamp}
            source={d.badgeSamples.sampleSource}
          />
        </Glass>

        <Glass variant="frost" className="flex flex-col gap-3 p-6">
          <p className="eyebrow">{d.sections.aiBanner}</p>
          <AIDisclaimer />
        </Glass>
      </div>
    </div>
  );
}
