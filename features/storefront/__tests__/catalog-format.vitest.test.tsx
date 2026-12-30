import { describe, expect, it } from "vitest";
import {
  formatDurationMinutes,
  formatProductCategory,
  formatServicePrice,
  isProviderVerified,
  resolveProductRating,
  resolveProviderRating,
  resolveServiceImage,
  resolveServiceRating,
} from "../lib/catalog-format";

describe("catalog-format", () => {
  it("formats QUOTE_REQUIRED using backend priceType field and inspectionFee", () => {
    expect(
      formatServicePrice({
        priceType: "QUOTE_REQUIRED",
        basePrice: 0,
        inspectionFee: 100_000,
      })
    ).toContain("Phí khảo sát");

    expect(
      formatServicePrice({
        priceType: "QUOTE_REQUIRED",
        basePrice: 0,
        inspectionFee: 150_000,
        inspectionFeePolicy: "NO_FEE",
      })
    ).toBe("Báo giá sau khảo sát");

    expect(
      formatServicePrice({
        priceType: "QUOTE_REQUIRED",
        basePrice: 0,
        inspectionFee: null,
      })
    ).toBe("Báo giá sau khảo sát");
  });

  it("formats FIXED price, free service, and missing price", () => {
    expect(formatServicePrice({ priceType: "FIXED", basePrice: 250_000 })).toContain("250");
    expect(formatServicePrice({ priceType: "FIXED", basePrice: 0 })).toBe("Miễn phí");
    expect(formatServicePrice({ priceType: "FIXED", basePrice: null })).toBe("Chưa xác định");
  });

  it("resolves service image prioritizing thumbnailUrl, galleryMedia, imageUrl, then category fallback", () => {
    expect(
      resolveServiceImage(
        {
          thumbnailUrl: "https://cdn.example/thumb.jpg",
          galleryMedia: [{ url: "https://cdn.example/g1.jpg" }],
          imageUrl: "https://cdn.example/legacy.jpg",
        },
        "https://cdn.example/cat.jpg"
      )
    ).toBe("https://cdn.example/thumb.jpg");

    expect(
      resolveServiceImage(
        {
          thumbnailUrl: null,
          galleryMedia: [],
          imageUrl: null,
        },
        "https://cdn.example/cat.jpg"
      )
    ).toBe("https://cdn.example/cat.jpg");

    expect(
      resolveServiceImage({
        thumbnailUrl: null,
        galleryMedia: [],
        imageUrl: null,
      })
    ).toBeNull();
  });

  it("suppresses seeded 4.9 rating when reviewCount is 0", () => {
    expect(
      resolveServiceRating({
        providerRatingAvg: 4.9,
        providerReviewCount: 0,
      })
    ).toBeNull();

    expect(
      resolveServiceRating({
        providerRatingAvg: 4.0,
        providerReviewCount: 3,
      })
    ).toEqual({ rating: 4.0, count: 3 });

    expect(resolveProductRating({ ratingAvg: 4.9, reviewCount: 0 })).toBeNull();
    expect(resolveProviderRating({ ratingAvg: 4.8, reviewCount: 0 })).toBeNull();
    expect(resolveProviderRating({ ratingAvg: 4.5, reviewCount: 12 })).toEqual({
      rating: 4.5,
      count: 12,
    });
  });

  it("translates raw product category enums to Vietnamese", () => {
    expect(formatProductCategory("SPARE_PARTS")).toBe("Linh kiện thay thế");
    expect(formatProductCategory("AIR_CONDITIONER")).toBe("Máy lạnh & điều hòa");
    expect(formatProductCategory("COOLING")).toBe("Điện lạnh");
  });

  it("verifies provider only when backend marks identityVerified or VERIFIED/APPROVED", () => {
    expect(isProviderVerified({ identityVerified: true })).toBe(true);
    expect(isProviderVerified({ verificationStatus: "APPROVED" })).toBe(true);
    expect(isProviderVerified({ identityVerified: false, verificationStatus: "PENDING" })).toBe(false);
    expect(isProviderVerified(null)).toBe(false);
  });

  it("formats estimatedDurationMinutes cleanly", () => {
    expect(formatDurationMinutes(45)).toBe("45 phút");
    expect(formatDurationMinutes(120)).toBe("2 giờ");
    expect(formatDurationMinutes(90)).toBe("1 giờ 30 phút");
    expect(formatDurationMinutes(0)).toBeNull();
  });
});
