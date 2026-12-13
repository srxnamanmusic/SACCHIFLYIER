
"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10kb" }));

// Allow only Sacchi Flyier website origins.
const allowedOrigins = [
  "https://sacchiflyier.in",
  "https://www.sacchiflyier.in"
];

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && !allowedOrigins.includes(origin)) {
    return res.status(403).json({
      success: false,
      message: "Origin not allowed."
    });
  }

  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

// Health check.
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Sacchi Flyier Reviews API is running."
  });
});

// Submit a customer review.
app.post("/api/reviews", reviewLimiter, async (req, res) => {
  try {
    const productId = String(req.body.product_id || "").trim();
    const customerName = String(req.body.customer_name || "").trim();
    const customerEmail = String(req.body.customer_email || "")
      .trim()
      .toLowerCase();
    const reviewText = String(req.body.review_text || "").trim();
    const rating = Number(req.body.rating);

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
      !productId ||
      productId.length > 150 ||
      !customerName ||
      customerName.length > 80 ||
      !emailPattern.test(customerEmail) ||
      customerEmail.length > 254 ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      reviewText.length < 5 ||
      reviewText.length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Please check your review details."
      });
    }

    const { error } = await supabase
      .from("product_reviews")
      .insert({
        product_id: productId,
        customer_name: customerName,
        customer_email: customerEmail,
        rating,
        review_text: reviewText,
        status: "pending"
      });

    if (error) {
      console.error("Review submission failed:", error.message);

      return res.status(500).json({
        success: false,
        message: "Your review could not be submitted. Please try again."
      });
    }

    return res.status(201).json({
      success: true,
      message: "Thank you! Your review has been submitted for approval."
    });

  } catch (error) {
    console.error("Review error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Something went wrong. Please try again."
    });
  }
});

// Retrieve approved reviews for a product.
app.get("/api/reviews/:productId", async (req, res) => {
  try {
    const productId = String(req.params.productId || "").trim();

    if (!productId || productId.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Invalid product."
      });
    }

    const { data, error } = await supabase
      .from("product_reviews")
      .select("id, product_id, customer_name, rating, review_text, created_at")
      .eq("product_id", productId)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Review retrieval failed:", error.message);

      return res.status(500).json({
        success: false,
        message: "Unable to load reviews."
      });
    }

    const reviews = data || [];
    const averageRating = reviews.length
      ? Number(
          (reviews.reduce((sum, review) => sum + review.rating, 0) /
            reviews.length).toFixed(1)
        )
      : null;

    return res.json({
      success: true,
      reviews,
      total: reviews.length,
      averageRating
    });

  } catch (error) {
    console.error("Review retrieval error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load reviews."
    });
  }
});

app.listen(PORT, () => {
  console.log(`Sacchi Flyier Reviews API running on port ${PORT}`);
});
