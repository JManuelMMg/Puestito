import 'package:flutter/material.dart';
import '../constants/asset_constants.dart';
import '../theme/puestito_tokens.dart';

class PuestitoTabItem {
  final IconData icon;
  final IconData activeIcon;
  final String label;
  final int badgeCount;

  const PuestitoTabItem({
    required this.icon,
    IconData? activeIcon,
    required this.label,
    this.badgeCount = 0,
  }) : activeIcon = activeIcon ?? icon;
}

/// Floating pill bottom tab bar matching Figma `Tab bar` (354x66, radius 33).
class PuestitoFloatingTabBar extends StatelessWidget {
  final List<PuestitoTabItem> items;
  final int currentIndex;
  final ValueChanged<int> onTap;

  const PuestitoFloatingTabBar({
    super.key,
    required this.items,
    required this.currentIndex,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(18, 6, 18, bottomInset > 0 ? bottomInset : 14),
      child: Container(
        height: 66,
        decoration: BoxDecoration(
          color: p.bgSurface,
          borderRadius: BorderRadius.circular(33),
          border: Border.all(color: p.separator, width: 1),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.08),
              blurRadius: 18,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
        child: Row(
          children: [
            for (int i = 0; i < items.length; i++)
              Expanded(
                child: _TabPillButton(
                  item: items[i],
                  selected: i == currentIndex,
                  onTap: () => onTap(i),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _TabPillButton extends StatelessWidget {
  final PuestitoTabItem item;
  final bool selected;
  final VoidCallback onTap;

  const _TabPillButton({
    required this.item,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    final fg = selected ? p.brandTerracota : p.labelSecondary;

    return Material(
      color: selected ? p.fillTerracotaTint : Colors.transparent,
      borderRadius: BorderRadius.circular(28),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(28),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  Icon(
                    selected ? item.activeIcon : item.icon,
                    size: 21,
                    color: fg,
                  ),
                  if (item.badgeCount > 0)
                    Positioned(
                      right: -8,
                      top: -4,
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
                          item.badgeCount > 99 ? '99+' : '${item.badgeCount}',
                          style: TextStyle(
                            color: p.onBrand,
                            fontSize: 9,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
                  color: fg,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Circular 54x54 floating Canelito assistant button (`Canelito · acceso`).
class CanelitoFloatingButton extends StatelessWidget {
  final VoidCallback onTap;

  const CanelitoFloatingButton({super.key, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Tooltip(
      message: 'Canelito · Asistente',
      child: Material(
        color: p.bgRaised,
        shape: CircleBorder(side: BorderSide(color: p.separator, width: 1)),
        elevation: 4,
        shadowColor: Colors.black.withValues(alpha: 0.14),
        child: InkWell(
          onTap: onTap,
          customBorder: const CircleBorder(),
          child: SizedBox(
            width: 54,
            height: 54,
            child: Padding(
              padding: const EdgeInsets.all(5),
              child: ClipOval(
                child: Image.asset(
                  AppAssets.canelitoAvatar,
                  fit: BoxFit.cover,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
