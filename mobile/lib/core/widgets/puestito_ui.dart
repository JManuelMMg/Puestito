import 'package:flutter/material.dart';
import '../constants/asset_constants.dart';
import '../theme/puestito_tokens.dart';

/// Circular 40x40 icon button used in top bars (back, close, bell, scanner).
class PuestitoIconWell extends StatelessWidget {
  final IconData icon;
  final VoidCallback? onTap;
  final String? tooltip;
  final Color? backgroundColor;
  final Color? iconColor;
  final double size;
  final int badgeCount;

  const PuestitoIconWell({
    super.key,
    required this.icon,
    this.onTap,
    this.tooltip,
    this.backgroundColor,
    this.iconColor,
    this.size = 40,
    this.badgeCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final child = Material(
      color: backgroundColor ?? p.bgSurface,
      shape: CircleBorder(
        side: BorderSide(color: p.separator, width: 1),
      ),
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: SizedBox(
          width: size,
          height: size,
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              Icon(
                icon,
                size: size * 0.52,
                color: iconColor ?? p.labelPrimary,
              ),
              if (badgeCount > 0)
                Positioned(
                  top: 4,
                  right: 4,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    constraints:
                        const BoxConstraints(minWidth: 16, minHeight: 16),
                    decoration: BoxDecoration(
                      color: p.brandTerracota,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      badgeCount > 99 ? '99+' : '$badgeCount',
                      style: TextStyle(
                        color: p.onBrand,
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
    if (tooltip != null) {
      return Tooltip(message: tooltip!, child: child);
    }
    return child;
  }
}

/// Top bar matching Figma's `Top bar` (height 44, wordmark or back well + trailing actions).
class PuestitoTopBar extends StatelessWidget {
  final bool showWordmark;
  final VoidCallback? onBack;
  final IconData backIcon;
  final List<Widget> trailing;

  const PuestitoTopBar({
    super.key,
    this.showWordmark = false,
    this.onBack,
    this.backIcon = Icons.chevron_left_rounded,
    this.trailing = const [],
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return SizedBox(
      height: 44,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          if (showWordmark)
            Text(
              'puestito',
              style: PuestitoText.title2(context, color: p.brandTerracota),
            )
          else if (onBack != null || Navigator.of(context).canPop())
            PuestitoIconWell(
              icon: backIcon,
              onTap: onBack ?? () => Navigator.of(context).maybePop(),
              tooltip: 'Regresar',
            )
          else
            const SizedBox(width: 40),
          if (trailing.isNotEmpty)
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (int i = 0; i < trailing.length; i++) ...[
                  if (i > 0) const SizedBox(width: 10),
                  trailing[i],
                ],
              ],
            ),
        ],
      ),
    );
  }
}

/// Primary pill CTA button (`height: 52`, `borderRadius: 999`).
class PuestitoPrimaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? leadingIcon;
  final IconData? trailingIcon;
  final bool loading;
  final Color? backgroundColor;
  final Color? foregroundColor;

  const PuestitoPrimaryButton({
    super.key,
    required this.label,
    this.onPressed,
    this.leadingIcon,
    this.trailingIcon,
    this.loading = false,
    this.backgroundColor,
    this.foregroundColor,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final bg = backgroundColor ?? p.brandTerracota;
    final fg = foregroundColor ?? p.onBrand;
    return SizedBox(
      width: double.infinity,
      height: 52,
      child: ElevatedButton(
        onPressed: loading ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: bg,
          foregroundColor: fg,
          disabledBackgroundColor: bg.withValues(alpha: 0.45),
          disabledForegroundColor: fg.withValues(alpha: 0.7),
          elevation: 0,
          shape: const StadiumBorder(),
          padding: const EdgeInsets.symmetric(horizontal: 20),
        ),
        child: loading
            ? SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(strokeWidth: 2.5, color: fg),
              )
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (leadingIcon != null) ...[
                    Icon(leadingIcon, size: 20),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      overflow: TextOverflow.ellipsis,
                      style: PuestitoText.headline(context, color: fg),
                    ),
                  ),
                  if (trailingIcon != null) ...[
                    const SizedBox(width: 8),
                    Icon(trailingIcon, size: 20),
                  ],
                ],
              ),
      ),
    );
  }
}

/// Tinted secondary or danger pill button.
class PuestitoTintedButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? leadingIcon;
  final bool isDanger;
  final bool loading;

  const PuestitoTintedButton({
    super.key,
    required this.label,
    this.onPressed,
    this.leadingIcon,
    this.isDanger = false,
    this.loading = false,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return PuestitoPrimaryButton(
      label: label,
      onPressed: onPressed,
      leadingIcon: leadingIcon,
      loading: loading,
      backgroundColor: isDanger ? p.fillErrorTint : p.fillTerracotaTint,
      foregroundColor: isDanger ? p.statusError : p.brandTerracota,
    );
  }
}

/// Text-only pill button (e.g., "Crear mi cuenta", "Volver al inicio").
class PuestitoGhostButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final Color? color;

  const PuestitoGhostButton({
    super.key,
    required this.label,
    this.onPressed,
    this.color,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final c = color ?? p.brandTerracotaPressed;
    return SizedBox(
      width: double.infinity,
      height: 50,
      child: TextButton(
        onPressed: onPressed,
        style: TextButton.styleFrom(
          foregroundColor: c,
          shape: const StadiumBorder(),
        ),
        child: Text(
          label,
          style: PuestitoText.headline(context, color: c),
        ),
      ),
    );
  }
}

/// Search field matching Figma `Search field` (`height: 48`, `radius: 14`, `fillCrema`).
class PuestitoSearchField extends StatelessWidget {
  final TextEditingController? controller;
  final String hintText;
  final VoidCallback? onTap;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final bool readOnly;
  final bool autofocus;
  final Widget? trailing;

  const PuestitoSearchField({
    super.key,
    this.controller,
    required this.hintText,
    this.onTap,
    this.onChanged,
    this.onSubmitted,
    this.readOnly = false,
    this.autofocus = false,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    if (readOnly && onTap != null) {
      return Material(
        color: p.fillCrema,
        borderRadius: BorderRadius.circular(PuestitoRadii.field),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(PuestitoRadii.field),
          child: SizedBox(
            height: 48,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Row(
                children: [
                  Icon(Icons.search_rounded,
                      size: 20, color: p.labelSecondary),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      hintText,
                      overflow: TextOverflow.ellipsis,
                      style: PuestitoText.body(context, color: p.labelSecondary),
                    ),
                  ),
                  if (trailing != null) trailing!,
                ],
              ),
            ),
          ),
        ),
      );
    }

    return Container(
      height: 48,
      decoration: BoxDecoration(
        color: p.fillCrema,
        borderRadius: BorderRadius.circular(PuestitoRadii.field),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 14),
      alignment: Alignment.center,
      child: Row(
        children: [
          Icon(Icons.search_rounded, size: 20, color: p.labelSecondary),
          const SizedBox(width: 8),
          Expanded(
            child: TextField(
              controller: controller,
              autofocus: autofocus,
              onChanged: onChanged,
              onSubmitted: onSubmitted,
              style: PuestitoText.body(context),
              decoration: InputDecoration(
                hintText: hintText,
                hintStyle:
                    PuestitoText.body(context, color: p.labelSecondary),
                border: InputBorder.none,
                isDense: true,
                contentPadding: EdgeInsets.zero,
              ),
            ),
          ),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}

/// Filter / category chip pill matching Figma (`borderRadius: 999`).
class PuestitoChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;

  const PuestitoChip({
    super.key,
    required this.label,
    this.selected = false,
    this.onTap,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Material(
      color: selected ? p.brandTerracota : p.bgSurface,
      shape: StadiumBorder(
        side: selected
            ? BorderSide.none
            : BorderSide(color: p.separator, width: 1),
      ),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 8),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(
                  icon,
                  size: 16,
                  color: selected ? p.onBrand : p.labelPrimary,
                ),
                const SizedBox(width: 6),
              ],
              Text(
                label,
                style: PuestitoText.subheadSemibold(
                  context,
                  color: selected ? p.onBrand : p.labelPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Surface card container (`bgSurface`, `borderRadius: 20..28`).
class PuestitoCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;
  final Color? color;
  final BorderSide? border;
  final VoidCallback? onTap;

  const PuestitoCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.radius = PuestitoRadii.cardMd,
    this.color,
    this.border,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Material(
      color: color ?? p.bgSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radius),
        side: border ?? BorderSide.none,
      ),
      clipBehavior: Clip.antiAlias,
      child: onTap != null
          ? InkWell(
              onTap: onTap,
              child: Padding(padding: padding, child: child),
            )
          : Padding(padding: padding, child: child),
    );
  }
}

/// Section header with title and optional trailing action link.
class PuestitoSectionHeader extends StatelessWidget {
  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  const PuestitoSectionHeader({
    super.key,
    required this.title,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(
            title,
            style: PuestitoText.title3(context),
            overflow: TextOverflow.ellipsis,
          ),
        ),
        if (actionLabel != null)
          GestureDetector(
            onTap: onAction,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 4),
              child: Text(
                actionLabel!,
                style: PuestitoText.subheadSemibold(
                  context,
                  color: p.brandTerracotaPressed,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Status badge pill (oliva, mostaza, error, talavera).
class PuestitoBadge extends StatelessWidget {
  final String label;
  final Color backgroundColor;
  final Color textColor;
  final IconData? icon;

  const PuestitoBadge({
    super.key,
    required this.label,
    required this.backgroundColor,
    required this.textColor,
    this.icon,
  });

  factory PuestitoBadge.oliva(BuildContext context, String label,
      {IconData? icon}) {
    final p = PuestitoPalette.of(context);
    return PuestitoBadge(
      label: label,
      backgroundColor: p.fillOlivaTint,
      textColor: p.textOliva,
      icon: icon,
    );
  }

  factory PuestitoBadge.mostaza(BuildContext context, String label,
      {IconData? icon}) {
    final p = PuestitoPalette.of(context);
    return PuestitoBadge(
      label: label,
      backgroundColor: p.fillMostazaTint,
      textColor: p.textMostaza,
      icon: icon,
    );
  }

  factory PuestitoBadge.error(BuildContext context, String label,
      {IconData? icon}) {
    final p = PuestitoPalette.of(context);
    return PuestitoBadge(
      label: label,
      backgroundColor: p.fillErrorTint,
      textColor: p.statusError,
      icon: icon,
    );
  }

  factory PuestitoBadge.terracota(BuildContext context, String label,
      {IconData? icon}) {
    final p = PuestitoPalette.of(context);
    return PuestitoBadge(
      label: label,
      backgroundColor: p.fillTerracotaTint,
      textColor: p.brandTerracota,
      icon: icon,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(PuestitoRadii.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 14, color: textColor),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: PuestitoText.footnoteSemibold(context, color: textColor),
          ),
        ],
      ),
    );
  }
}

/// Empty / Error / Loading state screen section with Canelito sticker.
class PuestitoStateView extends StatelessWidget {
  final String stickerAsset;
  final String title;
  final String subtitle;
  final String? primaryActionLabel;
  final VoidCallback? onPrimaryAction;
  final String? secondaryActionLabel;
  final VoidCallback? onSecondaryAction;

  const PuestitoStateView({
    super.key,
    this.stickerAsset = AppAssets.canelitoAvatar,
    required this.title,
    required this.subtitle,
    this.primaryActionLabel,
    this.onPrimaryAction,
    this.secondaryActionLabel,
    this.onSecondaryAction,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(24),
              child: Image.asset(
                stickerAsset,
                width: 148,
                height: 148,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => const SizedBox(
                  width: 120,
                  height: 120,
                  child: Icon(Icons.storefront_rounded, size: 64),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              title,
              textAlign: TextAlign.center,
              style: PuestitoText.title2(context),
            ),
            const SizedBox(height: 8),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: PuestitoText.subhead(context),
            ),
            if (primaryActionLabel != null && onPrimaryAction != null) ...[
              const SizedBox(height: 24),
              PuestitoPrimaryButton(
                label: primaryActionLabel!,
                onPressed: onPrimaryAction,
              ),
            ],
            if (secondaryActionLabel != null && onSecondaryAction != null) ...[
              const SizedBox(height: 8),
              PuestitoGhostButton(
                label: secondaryActionLabel!,
                onPressed: onSecondaryAction,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
