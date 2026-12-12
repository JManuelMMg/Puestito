import 'package:flutter/material.dart';
import '../theme/puestito_tokens.dart';

/// Labeled form field matching Figma's `Campo *` (`13px SemiBold` label,
/// `48px+` surface container, `14px` radius, `1.5px separator` border).
class PuestitoFormField extends StatelessWidget {
  final String label;
  final String hintText;
  final TextEditingController? controller;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final bool obscureText;
  final Widget? suffixIcon;
  final Widget? prefixIcon;
  final String? Function(String?)? validator;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onFieldSubmitted;
  final int maxLines;
  final bool readOnly;
  final VoidCallback? onTap;

  const PuestitoFormField({
    super.key,
    required this.label,
    required this.hintText,
    this.controller,
    this.keyboardType,
    this.textInputAction,
    this.obscureText = false,
    this.suffixIcon,
    this.prefixIcon,
    this.validator,
    this.onChanged,
    this.onFieldSubmitted,
    this.maxLines = 1,
    this.readOnly = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: PuestitoText.footnoteSemibold(context, color: p.labelSecondary),
        ),
        const SizedBox(height: 6),
        TextFormField(
          controller: controller,
          keyboardType: keyboardType,
          textInputAction: textInputAction,
          obscureText: obscureText,
          validator: validator,
          onChanged: onChanged,
          onFieldSubmitted: onFieldSubmitted,
          maxLines: maxLines,
          readOnly: readOnly,
          onTap: onTap,
          style: PuestitoText.body(context),
          decoration: InputDecoration(
            hintText: hintText,
            hintStyle: PuestitoText.body(context, color: p.labelTertiary),
            filled: true,
            fillColor: p.bgSurface,
            prefixIcon: prefixIcon,
            suffixIcon: suffixIcon,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 14,
              vertical: 13,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PuestitoRadii.field),
              borderSide: BorderSide(color: p.separator, width: 1.5),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PuestitoRadii.field),
              borderSide: BorderSide(color: p.separator, width: 1.5),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PuestitoRadii.field),
              borderSide: BorderSide(color: p.brandTerracota, width: 1.5),
            ),
            errorBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PuestitoRadii.field),
              borderSide: BorderSide(color: p.statusError, width: 1.5),
            ),
            focusedErrorBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(PuestitoRadii.field),
              borderSide: BorderSide(color: p.statusError, width: 1.5),
            ),
          ),
        ),
      ],
    );
  }
}

/// Informational banner matching Figma's `Aviso` (`fillCrema`, radius `14`, shield/info icon).
class PuestitoInfoBanner extends StatelessWidget {
  final IconData icon;
  final String text;
  final Color? backgroundColor;
  final Color? iconColor;

  const PuestitoInfoBanner({
    super.key,
    required this.icon,
    required this.text,
    this.backgroundColor,
    this.iconColor,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: backgroundColor ?? p.fillCrema,
        borderRadius: BorderRadius.circular(PuestitoRadii.field),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: iconColor ?? p.labelSecondary),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: PuestitoText.footnote(context, color: p.labelSecondary),
            ),
          ),
        ],
      ),
    );
  }
}
