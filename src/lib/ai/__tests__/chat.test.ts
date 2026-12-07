import { describe, expect, it } from "vitest";
import { buildChatSystemPrompt, generateChatReply } from "../chat-provider";
import { ChatRequestSchema } from "../chat-tools";

describe("ai/chat tools & basic mode router", () => {
  it("validates chat payloads with zod", () => {
    const ok = ChatRequestSchema.safeParse({
      message: "Aaj gehu ka bhav?",
      locale: "hi",
      context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
    });
    expect(ok.success).toBe(true);

    const emptyMsg = ChatRequestSchema.safeParse({
      message: "   ",
      locale: "en",
    });
    expect(emptyMsg.success).toBe(false);
  });

  it("answers price questions in Basic mode with tool-sourced card (source + fetchedAt)", async () => {
    const orig = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const res = await generateChatReply({
        message: "Aaj gehu ka bhav?",
        locale: "en",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
      });
      expect(res.mode).toBe("basic");
      expect(res.cards[0]?.kind).toBe("price");
      if (res.cards[0]?.kind === "price") {
        expect(res.cards[0].source).toContain("Agmarknet");
        expect(res.cards[0].fetchedAt).toBeTruthy();
        expect(res.reply).toContain(String(res.cards[0].modal.toLocaleString("en-IN")));
      }
    } finally {
      if (orig !== undefined) process.env.GEMINI_API_KEY = orig;
    }
  });

  it("returns honest Abhi data nahi mila when tool returns no data", async () => {
    const orig = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const res = await generateChatReply({
        message: "Aaj gehu ka bhav?",
        locale: "hi",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: false },
        simulateToolFailure: true,
      });
      expect(res.reply).toBe("Abhi data nahi mila");
      expect(res.cards).toEqual([]);
    } finally {
      if (orig !== undefined) process.env.GEMINI_API_KEY = orig;
    }
  });

  it("routes disease and KCC queries with strict safety rules", async () => {
    const disease = await generateChatReply({
      message: "Meri gehu ki patti pe yellow rust disease hai, spray batao",
      locale: "en",
      context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
    });
    expect(disease.reply).toContain("/disease");
    expect(disease.reply).toContain("KVK");
    expect(disease.cards.some((c) => c.kind === "link" && c.href === "/disease")).toBe(true);

    const kcc = await generateChatReply({
      message: "What is KCC loan eligibility?",
      locale: "en",
      context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
    });
    expect(kcc.reply).toContain("Information only");
    expect(kcc.includeAdviceDisclaimer).toBe(false);
  });

  it("injects today, season, language, state, district, and crop into system prompt", () => {
    const prompt = buildChatSystemPrompt({
      message: "Kheti advice",
      locale: "hi",
      context: {
        state: "mp",
        district: "bhopal",
        crop: "wheat",
        demoMode: true,
        today: "2025-12-12",
        season: "rabi",
      },
    });
    expect(prompt).toContain("2025-12-12");
    expect(prompt).toContain("Rabi 2025-26");
    expect(prompt).toContain("language=hi");
    expect(prompt).toContain("state=mp");
    expect(prompt).toContain("district=bhopal");
    expect(prompt).toContain("crop=wheat");
  });

  it("answers 'Aaj kaun sa season hai?' using injected today date and season helpers", async () => {
    const orig = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const zaidReply = await generateChatReply({
        message: "Aaj kaun sa season hai?",
        locale: "en",
        context: {
          state: "mp",
          district: "bhopal",
          crop: "wheat",
          demoMode: true,
          today: "2026-04-01",
          season: "zaid",
        },
      });
      expect(zaidReply.mode).toBe("basic");
      expect(zaidReply.reply).toContain("Zaid 2026");
      expect(zaidReply.reply).toContain("2026-04-01");
      expect(zaidReply.reply).toContain("General guidance: varies by state and crop");

      const kharifReply = await generateChatReply({
        message: "आज कौन सा सीज़न है?",
        locale: "hi",
        context: {
          state: "mp",
          district: "bhopal",
          crop: "wheat",
          demoMode: true,
          today: "2026-06-01",
          season: "kharif",
        },
      });
      expect(kharifReply.reply).toContain("खरीफ़");
      expect(kharifReply.reply).toContain("2026-06-01");
    } finally {
      if (orig !== undefined) process.env.GEMINI_API_KEY = orig;
    }
  });

  it("produces distinct relevant replies for Namaste, crop rate, MSP, crop rotation, weather, and pesticide dose", async () => {
    const origKey = process.env.GEMINI_API_KEY;
    const origModel = process.env.GEMINI_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;

    const ctx = {
      state: "mp",
      district: "bhopal",
      crop: "wheat",
      demoMode: true,
    } as const;

    try {
      const namaste = await generateChatReply({
        message: "Namaste",
        locale: "en",
        context: ctx,
      });
      expect(namaste.cards).toEqual([]);
      expect(namaste.reply).toContain("FarmerDiary assistant");
      expect(namaste.reply).not.toContain("2,317");

      const hii = await generateChatReply({
        message: "hii",
        locale: "en",
        context: ctx,
      });
      expect(hii.cards).toEqual([]);
      expect(hii.reply).toContain("FarmerDiary assistant");
      expect(hii.reply).not.toContain("2,317");

      const webappHelp = await generateChatReply({
        message: "Tell me all FarmerDiary webapp features",
        locale: "en",
        context: ctx,
      });
      expect(webappHelp.cards).toEqual([]);
      expect(webappHelp.reply).toContain("/prices");
      expect(webappHelp.reply).toContain("/profit");
      expect(webappHelp.reply).toContain("/disease");

      const wheatRate = await generateChatReply({
        message: "Gehu ka rate kya hai?",
        locale: "en",
        context: ctx,
      });
      expect(wheatRate.cards[0]?.kind).toBe("price");
      expect(wheatRate.reply).toContain("wheat");

      const msp = await generateChatReply({
        message: "What is MSP?",
        locale: "en",
        context: ctx,
      });
      expect(msp.reply).toContain("Minimum Support Price");
      expect(msp.cards).toEqual([]);

      const rotation = await generateChatReply({
        message: "What is crop rotation?",
        locale: "en",
        context: ctx,
      });
      expect(rotation.reply).toContain("General guidance");
      expect(rotation.reply.toLowerCase()).toContain("pulses");
      expect(rotation.reply).toContain("KVK");
      expect(rotation.cards).toEqual([]);

      const rain = await generateChatReply({
        message: "Kal baarish hogi?",
        locale: "hi",
        context: ctx,
      });
      expect(rain.cards[0]?.kind).toBe("weather");
      expect(rain.reply).toMatch(/बारिश संभावना|baarish ki sambhavna/i);

      const dose = await generateChatReply({
        message: "How many ml/l pesticide dose should I spray?",
        locale: "en",
        context: ctx,
      });
      expect(dose.reply.toLowerCase()).toContain("cannot suggest pesticide");
      expect(dose.reply).toContain("KVK");
      expect(dose.cards.some((c) => c.kind === "link" && c.href === "/disease")).toBe(true);

      const bajra = await generateChatReply({
        message: "Bajra ka bhav?",
        locale: "en",
        context: ctx,
      });
      expect(bajra.cards[0]?.kind).toBe("price");
      if (bajra.cards[0]?.kind === "price") {
        expect(bajra.cards[0].crop).toBe("bajra");
      }

      // Distinct replies across distinct questions
      expect(
        new Set([namaste.reply, wheatRate.reply, msp.reply, rotation.reply, rain.reply, dose.reply]).size
      ).toBe(6);
    } finally {
      if (origKey !== undefined) process.env.GEMINI_API_KEY = origKey;
      if (origModel !== undefined) process.env.GEMINI_MODEL = origModel;
    }
  });

  it("prompts for missing location instead of defaulting to Bhopal, and handles no-data vs general queries cleanly", async () => {
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const noLocPrice = await generateChatReply({
        message: "Gehu ka rate kya hai?",
        locale: "en",
        context: { state: "", district: "", crop: "wheat", demoMode: true },
      });
      expect(noLocPrice.cards).toEqual([]);
      expect(noLocPrice.reply.toLowerCase()).toContain("state and district");
      expect(noLocPrice.reply.toLowerCase()).not.toContain("bhopal");

      const noLocWeather = await generateChatReply({
        message: "Kal baarish hogi?",
        locale: "hi",
        context: { state: "", district: "", crop: "wheat", demoMode: true },
      });
      expect(noLocWeather.cards).toEqual([]);
      expect(noLocWeather.reply).toMatch(/स्थान चुनें|district\/mandi/i);
      expect(noLocWeather.reply.toLowerCase()).not.toContain("bhopal");

      const liveGeneral = await generateChatReply({
        message: "What is crop rotation?",
        locale: "en",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: false },
      });
      expect(liveGeneral.reply).toContain("Crop rotation");
      expect(liveGeneral.reply).not.toBe("Abhi data nahi mila");
    } finally {
      if (origKey !== undefined) process.env.GEMINI_API_KEY = origKey;
    }
  });
});
