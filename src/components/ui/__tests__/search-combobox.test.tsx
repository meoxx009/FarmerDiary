// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-context";
import { CropCombobox } from "@/components/ui/crop-combobox";
import { SearchCombobox } from "@/components/ui/search-combobox";

describe("CropCombobox & SearchCombobox list visibility", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: "",
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
    if (!globalThis.ResizeObserver) {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("renders visible crop items inside the portal popover when opened (never blank)", async () => {
    await act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(CropCombobox, {
            value: "wheat",
            onChange: vi.fn(),
            testId: "crop-picker",
          })
        )
      );
    });

    const trigger = document.querySelector<HTMLButtonElement>('[data-testid="crop-picker"]');
    expect(trigger).not.toBeNull();
    await act(async () => {
      trigger?.click();
      await new Promise((r) => setTimeout(r, 40));
    });

    const listbox = document.getElementById("search-combobox-listbox");
    expect(listbox).not.toBeNull();
    const items = listbox?.querySelectorAll('[cmdk-item]') ?? [];
    expect(items.length).toBeGreaterThan(20);
  });

  it("falls back to non-blank visible rows even when virtualized=true in jsdom", async () => {
    const manyItems = Array.from({ length: 120 }, (_, i) => ({
      value: `crop-${i}`,
      label: `Crop Item ${i}`,
    }));
    await act(async () => {
      root.render(
        React.createElement(SearchCombobox, {
          items: manyItems,
          value: null,
          onChange: vi.fn(),
          virtualized: true,
          testId: "virt-picker",
        })
      );
    });

    const trigger = document.querySelector<HTMLButtonElement>('[data-testid="virt-picker"]');
    await act(async () => {
      trigger?.click();
      await new Promise((r) => setTimeout(r, 40));
    });

    const listbox = document.getElementById("search-combobox-listbox");
    const rendered = listbox?.querySelectorAll('[cmdk-item]') ?? [];
    expect(rendered.length).toBe(120);
  });
});
