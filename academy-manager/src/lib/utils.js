import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * cn helper: Combines multiple Tailwind CSS class names
 * and safely resolves any conflicting styles.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Format a number as Pakistani Rupee currency (e.g. 5000 -> Rs. 5,000)
 */
export function formatPKR(amount) {
  if (amount === undefined || amount === null || isNaN(amount)) {
    return "Rs. 0";
  }
  return `Rs. ${Number(amount).toLocaleString("en-PK")}`;
}

/**
 * Format a date string into a readable format (e.g. "2026-11-03" -> "03 Nov 2026")
 */
export function formatDate(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Calculate grade based on percentage:
 * 90 and above: A+
 * 80 to 89: A
 * 70 to 79: B
 * 60 to 69: C
 * 50 to 59: D
 * Below 50: F (fail)
 */
export function calculateGrade(percentage) {
  if (percentage === undefined || percentage === null || isNaN(percentage)) {
    return "F";
  }
  const pct = Number(percentage);
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  if (pct >= 50) return "D";
  return "F";
}

/**
 * Return badge variant for a letter grade:
 * A+, A: success
 * B: info
 * C, D: warning
 * F: danger
 */
export function getGradeBadgeVariant(grade) {
  if (grade === "A+" || grade === "A") return "success";
  if (grade === "B") return "info";
  if (grade === "C" || grade === "D") return "warning";
  return "danger";
}

/**
 * Normalizes any Pakistani mobile number to 11 digits: 03XXXXXXXXX
 */
export function normalizePakistaniPhone(phone) {
  if (!phone || typeof phone !== "string") return "";
  let digits = phone.replace(/[^0-9]/g, "");

  if (digits.startsWith("923") && digits.length === 12) {
    digits = "0" + digits.slice(2);
  } else if (digits.startsWith("00923") && digits.length === 14) {
    digits = "0" + digits.slice(4);
  } else if (digits.startsWith("3") && digits.length === 10) {
    digits = "0" + digits;
  }

  return digits;
}

/**
 * Validates if the phone number is a valid 11-digit Pakistani mobile number starting with 03.
 */
export function isValidPakistaniPhone(phone) {
  const normalized = normalizePakistaniPhone(phone);
  return /^03[0-9]{9}$/.test(normalized);
}

/**
 * Formats 03001234567 to 0300-1234567
 */
export function formatPakistaniPhone(phone) {
  const norm = normalizePakistaniPhone(phone);
  if (norm.length === 11) {
    return `${norm.slice(0, 4)}-${norm.slice(4)}`;
  }
  return phone;
}



