import type { GlobalThemeOverrides } from 'naive-ui';

/** Shared by the application and teleported controls, menus and dialogs. */
export function consoleTheme(dark: boolean, radius: number): GlobalThemeOverrides {
  const surface = dark ? '#181d27' : '#ffffff';
  const subtle = dark ? '#202736' : '#f8fafc';
  const divider = dark ? '#303948' : '#e5e9f0';
  const border = dark ? '#414d60' : '#d6dce6';
  const muted = dark ? '#aebbd0' : '#526176';
  const ink = dark ? '#e6edf7' : '#182030';
  const hover = dark ? '#272f40' : '#f1f5f9';
  const corner = radius + 'px';
  return {
    common: {
      borderRadius: corner,
      borderRadiusSmall: Math.max(0, radius - 2) + 'px',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
      fontSize: '14px',
      fontSizeMini: '12px',
      fontSizeTiny: '12px',
      fontSizeSmall: '13px',
      fontSizeMedium: '14px',
      fontSizeLarge: '15px',
      heightMini: '22px',
      heightTiny: '24px',
      heightSmall: '30px',
      heightMedium: '34px',
      heightLarge: '38px',
      textColor1: ink,
      textColor2: ink,
      textColor3: muted,
      placeholderColor: dark ? '#98a6bb' : '#728096',
      borderColor: border,
      dividerColor: divider,
      hoverColor: hover,
      tableHeaderColor: subtle,
      cardColor: surface,
      modalColor: surface,
      popoverColor: surface,
      inputColor: surface,
      boxShadow1: dark ? '0 4px 16px #0005' : '0 4px 16px #0f172a0d, 0 1px 3px #0f172a0a',
      boxShadow2: '0 8px 28px #0206171c, 0 2px 6px #0206170d'
    },
    Button: {
      fontWeight: '500',
      borderRadiusSmall: corner,
      borderRadiusMedium: corner,
      borderRadiusTiny: corner,
      color: surface,
      border: '1px solid ' + border,
      textColor: ink
    },
    Input: { borderRadius: corner, border: '1px solid ' + border },
    Form: { labelTextColor: muted, labelFontWeight: '500' },
    Tag: {
      borderRadius: Math.min(5, radius) + 'px',
      heightSmall: '21px',
      heightMedium: '23px',
      fontSizeSmall: '12px',
      fontSizeMedium: '12px'
    },
    DataTable: {
      borderRadius: corner,
      borderColor: divider,
      tdColor: surface,
      tdColorHover: hover,
      tdColorStriped: subtle,
      thColor: subtle,
      thTextColor: muted,
      thFontWeight: '600',
      tdTextColor: ink,
      fontSizeSmall: '13px',
      fontSizeMedium: '13px',
      fontSizeLarge: '14px',
      thPaddingSmall: '8px 10px',
      thPaddingMedium: '10px 12px',
      thPaddingLarge: '12px 14px',
      tdPaddingSmall: '7px 10px',
      tdPaddingMedium: '9px 12px',
      tdPaddingLarge: '11px 14px',
      paginationMargin: '10px 0 0'
    },
    Card: {
      borderColor: divider,
      borderRadius: radius ? radius + 4 + 'px' : '0px',
      titleTextColor: ink,
      titleFontWeight: '600',
      fontSizeSmall: '13px',
      fontSizeMedium: '14px',
      paddingSmall: '12px 16px',
      paddingMedium: '16px 20px',
      titleFontSizeSmall: '14px',
      titleFontSizeMedium: '16px'
    },
    Menu: { itemTextColor: muted, itemIconColor: muted, itemColorHover: hover, borderRadius: corner },
    Tooltip: { color: dark ? '#334155' : '#1e293b', textColor: '#f8fafc', borderRadius: corner }
  };
}
