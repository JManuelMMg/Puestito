import 'package:flutter/material.dart';

/// Semantic color tokens extracted directly from Figma:
/// - Light mode: `Puestito App Rediseño` (node 63:92)
/// - Dark mode: `Puestito App · Modo oscuro` (node 119:2)
@immutable
class PuestitoPalette extends ThemeExtension<PuestitoPalette> {
  final Color bgCanvas;
  final Color bgSurface;
  final Color bgRaised;

  final Color fillCrema;
  final Color fillTerracotaTint;
  final Color fillTalaveraTint;
  final Color fillTurquesaTint;
  final Color fillOlivaTint;
  final Color fillMostazaTint;
  final Color fillJamaicaTint;
  final Color fillErrorTint;

  final Color labelPrimary;
  final Color labelSecondary;
  final Color labelTertiary;
  final Color separator;

  final Color brandTerracota;
  final Color brandTerracotaPressed;
  final Color brandMostaza;
  final Color brandOliva;
  final Color textOliva;
  final Color textMostaza;
  final Color statusError;
  final Color onBrand;

  const PuestitoPalette({
    required this.bgCanvas,
    required this.bgSurface,
    required this.bgRaised,
    required this.fillCrema,
    required this.fillTerracotaTint,
    required this.fillTalaveraTint,
    required this.fillTurquesaTint,
    required this.fillOlivaTint,
    required this.fillMostazaTint,
    required this.fillJamaicaTint,
    required this.fillErrorTint,
    required this.labelPrimary,
    required this.labelSecondary,
    required this.labelTertiary,
    required this.separator,
    required this.brandTerracota,
    required this.brandTerracotaPressed,
    required this.brandMostaza,
    required this.brandOliva,
    required this.textOliva,
    required this.textMostaza,
    required this.statusError,
    required this.onBrand,
  });

  static const PuestitoPalette light = PuestitoPalette(
    bgCanvas: Color(0xFFF7F1E3),
    bgSurface: Color(0xFFFFFDF8),
    bgRaised: Color(0xFFFFFFFF),
    fillCrema: Color(0xFFEFE3C9),
    fillTerracotaTint: Color(0xFFF5E1D3),
    fillTalaveraTint: Color(0xFFDCE8F0),
    fillTurquesaTint: Color(0xFFD8EBE6),
    fillOlivaTint: Color(0xFFE7ECD2),
    fillMostazaTint: Color(0xFFF8E9CC),
    fillJamaicaTint: Color(0xFFF5DDE4),
    fillErrorTint: Color(0xFFF9E0DB),
    labelPrimary: Color(0xFF302D24),
    labelSecondary: Color(0xFF6B6556),
    labelTertiary: Color(0xFF8A826F),
    separator: Color(0xFFE6DBC3),
    brandTerracota: Color(0xFFB75D29),
    brandTerracotaPressed: Color(0xFF9C4A1E),
    brandMostaza: Color(0xFFD99D48),
    brandOliva: Color(0xFF7F913D),
    textOliva: Color(0xFF4E5B1F),
    textMostaza: Color(0xFF7A4F0C),
    statusError: Color(0xFFB3261E),
    onBrand: Color(0xFFFFFFFF),
  );

  static const PuestitoPalette dark = PuestitoPalette(
    bgCanvas: Color(0xFF17150F),
    bgSurface: Color(0xFF24221C),
    bgRaised: Color(0xFF2E2B24),
    fillCrema: Color(0xFF2B271E),
    fillTerracotaTint: Color(0xFF4A2D1C),
    fillTalaveraTint: Color(0xFF1F303D),
    fillTurquesaTint: Color(0xFF1D3530),
    fillOlivaTint: Color(0xFF2B331C),
    fillMostazaTint: Color(0xFF3D3018),
    fillJamaicaTint: Color(0xFF3D212A),
    fillErrorTint: Color(0xFF421F1B),
    labelPrimary: Color(0xFFF5EEDD),
    labelSecondary: Color(0xFFB8AF9B),
    labelTertiary: Color(0xFF8C8370),
    separator: Color(0xFF3D382C),
    brandTerracota: Color(0xFFD9763F),
    brandTerracotaPressed: Color(0xFFE8895A),
    brandMostaza: Color(0xFFE5AD5B),
    brandOliva: Color(0xFF9BB052),
    textOliva: Color(0xFFB5C779),
    textMostaza: Color(0xFFE5AD5B),
    statusError: Color(0xFFF28B82),
    onBrand: Color(0xFF24221C),
  );

  static PuestitoPalette of(BuildContext context) {
    final ext = Theme.of(context).extension<PuestitoPalette>();
    if (ext != null) return ext;
    return Theme.of(context).brightness == Brightness.dark ? dark : light;
  }

  @override
  PuestitoPalette copyWith({
    Color? bgCanvas,
    Color? bgSurface,
    Color? bgRaised,
    Color? fillCrema,
    Color? fillTerracotaTint,
    Color? fillTalaveraTint,
    Color? fillTurquesaTint,
    Color? fillOlivaTint,
    Color? fillMostazaTint,
    Color? fillJamaicaTint,
    Color? fillErrorTint,
    Color? labelPrimary,
    Color? labelSecondary,
    Color? labelTertiary,
    Color? separator,
    Color? brandTerracota,
    Color? brandTerracotaPressed,
    Color? brandMostaza,
    Color? brandOliva,
    Color? textOliva,
    Color? textMostaza,
    Color? statusError,
    Color? onBrand,
  }) {
    return PuestitoPalette(
      bgCanvas: bgCanvas ?? this.bgCanvas,
      bgSurface: bgSurface ?? this.bgSurface,
      bgRaised: bgRaised ?? this.bgRaised,
      fillCrema: fillCrema ?? this.fillCrema,
      fillTerracotaTint: fillTerracotaTint ?? this.fillTerracotaTint,
      fillTalaveraTint: fillTalaveraTint ?? this.fillTalaveraTint,
      fillTurquesaTint: fillTurquesaTint ?? this.fillTurquesaTint,
      fillOlivaTint: fillOlivaTint ?? this.fillOlivaTint,
      fillMostazaTint: fillMostazaTint ?? this.fillMostazaTint,
      fillJamaicaTint: fillJamaicaTint ?? this.fillJamaicaTint,
      fillErrorTint: fillErrorTint ?? this.fillErrorTint,
      labelPrimary: labelPrimary ?? this.labelPrimary,
      labelSecondary: labelSecondary ?? this.labelSecondary,
      labelTertiary: labelTertiary ?? this.labelTertiary,
      separator: separator ?? this.separator,
      brandTerracota: brandTerracota ?? this.brandTerracota,
      brandTerracotaPressed:
          brandTerracotaPressed ?? this.brandTerracotaPressed,
      brandMostaza: brandMostaza ?? this.brandMostaza,
      brandOliva: brandOliva ?? this.brandOliva,
      textOliva: textOliva ?? this.textOliva,
      textMostaza: textMostaza ?? this.textMostaza,
      statusError: statusError ?? this.statusError,
      onBrand: onBrand ?? this.onBrand,
    );
  }

  @override
  PuestitoPalette lerp(ThemeExtension<PuestitoPalette>? other, double t) {
    if (other is! PuestitoPalette) return this;
    return PuestitoPalette(
      bgCanvas: Color.lerp(bgCanvas, other.bgCanvas, t)!,
      bgSurface: Color.lerp(bgSurface, other.bgSurface, t)!,
      bgRaised: Color.lerp(bgRaised, other.bgRaised, t)!,
      fillCrema: Color.lerp(fillCrema, other.fillCrema, t)!,
      fillTerracotaTint:
          Color.lerp(fillTerracotaTint, other.fillTerracotaTint, t)!,
      fillTalaveraTint:
          Color.lerp(fillTalaveraTint, other.fillTalaveraTint, t)!,
      fillTurquesaTint:
          Color.lerp(fillTurquesaTint, other.fillTurquesaTint, t)!,
      fillOlivaTint: Color.lerp(fillOlivaTint, other.fillOlivaTint, t)!,
      fillMostazaTint: Color.lerp(fillMostazaTint, other.fillMostazaTint, t)!,
      fillJamaicaTint: Color.lerp(fillJamaicaTint, other.fillJamaicaTint, t)!,
      fillErrorTint: Color.lerp(fillErrorTint, other.fillErrorTint, t)!,
      labelPrimary: Color.lerp(labelPrimary, other.labelPrimary, t)!,
      labelSecondary: Color.lerp(labelSecondary, other.labelSecondary, t)!,
      labelTertiary: Color.lerp(labelTertiary, other.labelTertiary, t)!,
      separator: Color.lerp(separator, other.separator, t)!,
      brandTerracota: Color.lerp(brandTerracota, other.brandTerracota, t)!,
      brandTerracotaPressed:
          Color.lerp(brandTerracotaPressed, other.brandTerracotaPressed, t)!,
      brandMostaza: Color.lerp(brandMostaza, other.brandMostaza, t)!,
      brandOliva: Color.lerp(brandOliva, other.brandOliva, t)!,
      textOliva: Color.lerp(textOliva, other.textOliva, t)!,
      textMostaza: Color.lerp(textMostaza, other.textMostaza, t)!,
      statusError: Color.lerp(statusError, other.statusError, t)!,
      onBrand: Color.lerp(onBrand, other.onBrand, t)!,
    );
  }
}

/// Exact Figma typographic scale (`Puestito/*`).
class PuestitoText {
  PuestitoText._();

  static TextStyle heroMetric(BuildContext context, {Color? color}) =>
      TextStyle(
        fontSize: 44,
        fontWeight: FontWeight.w700,
        height: 50 / 44,
        letterSpacing: -1.2,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle largeTitle(BuildContext context, {Color? color}) =>
      TextStyle(
        fontSize: 34,
        fontWeight: FontWeight.w700,
        height: 41 / 34,
        letterSpacing: -0.9,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle title1(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 28,
        fontWeight: FontWeight.w700,
        height: 34 / 28,
        letterSpacing: -0.7,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle title2(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        height: 28 / 22,
        letterSpacing: -0.5,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle title3(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 20,
        fontWeight: FontWeight.w600,
        height: 25 / 20,
        letterSpacing: -0.4,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle headline(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 17,
        fontWeight: FontWeight.w600,
        height: 22 / 17,
        letterSpacing: -0.3,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle body(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 17,
        fontWeight: FontWeight.w400,
        height: 22 / 17,
        letterSpacing: -0.3,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle callout(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w400,
        height: 21 / 16,
        letterSpacing: -0.2,
        color: color ?? PuestitoPalette.of(context).labelSecondary,
      );

  static TextStyle subhead(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w400,
        height: 20 / 15,
        letterSpacing: -0.15,
        color: color ?? PuestitoPalette.of(context).labelSecondary,
      );

  static TextStyle subheadSemibold(BuildContext context, {Color? color}) =>
      TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        height: 20 / 15,
        letterSpacing: -0.15,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle footnote(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w400,
        height: 18 / 13,
        letterSpacing: 0,
        color: color ?? PuestitoPalette.of(context).labelSecondary,
      );

  static TextStyle footnoteSemibold(BuildContext context, {Color? color}) =>
      TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        height: 18 / 13,
        letterSpacing: 0,
        color: color ?? PuestitoPalette.of(context).labelPrimary,
      );

  static TextStyle caption(BuildContext context, {Color? color}) => TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        height: 16 / 12,
        letterSpacing: 0,
        color: color ?? PuestitoPalette.of(context).labelSecondary,
      );
}

class PuestitoRadii {
  PuestitoRadii._();

  static const double cardLg = 28;
  static const double card = 24;
  static const double cardMd = 20;
  static const double field = 14;
  static const double chip = 999;
  static const double pill = 999;
}
