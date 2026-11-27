export const CHART_THEME = {
  bgDark: '#111C18',
  tooltipBorder: 'rgba(196, 223, 125, 0.35)',
  textOnDark: '#F3F5F1',
  textPrimary: '#141B18',
  textSecondary: '#48544E',
  axisLine: '#C2C5BA',
  splitLine: '#E8E9E2',
  radarAreaEven: '#FAFAF7',
  radarAreaOdd: '#EEEFE9',
  primarySeries: '#126B47',
  peakSeries: '#B85D0B',
  secondarySeries: '#111C18',
} as const;

export const COMPARE_SERIES_PALETTE = ['#126B47', '#B85D0B', '#1D5FA8', '#6D594A'] as const;

export const CHART_TOOLTIP_STYLE = {
  backgroundColor: CHART_THEME.bgDark,
  borderColor: CHART_THEME.tooltipBorder,
  textStyle: { color: CHART_THEME.textOnDark, fontSize: 12, fontFamily: 'IBM Plex Sans, sans-serif' },
};
