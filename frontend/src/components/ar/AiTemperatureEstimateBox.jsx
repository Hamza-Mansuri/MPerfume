import React from 'react';
import { Sparkles, AlertCircle } from 'lucide-react';
import { estimateTemperatureLongevity } from '../../utils/trialTemperatureEstimate.js';

/**
 * Secondary UI guidance card / badge displaying deterministic AI Longevity Estimate
 * from (environment, temperature). Clearly visually distinguished from Actual Fragrance Longevity.
 */
export default function AiTemperatureEstimateBox({
  environment = 'NORMAL_ROOM',
  temperature = '',
  variant = 'callout', // 'callout' | 'compact' | 'pill'
  showRequiredError = false,
}) {
  const est = estimateTemperatureLongevity(environment, temperature);

  if (variant === 'pill') {
    if (!est.valid) return null;
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 10.5,
          fontWeight: 600,
          padding: '2px 7px',
          borderRadius: 4,
          background: '#f8fafc',
          color: '#475569',
          border: '1px dashed #cbd5e1',
        }}
        title={`${est.summary} ${est.disclaimer}`}
      >
        <Sparkles size={10} style={{ color: '#6366f1' }} />
        <span>AI Est: ~{est.rangeLabel}</span>
      </span>
    );
  }

  if (variant === 'compact') {
    if (est.isEmpty) {
      return (
        <div
          style={{
            marginTop: 4,
            fontSize: 11,
            color: showRequiredError ? '#dc2626' : '#64748b',
            fontWeight: showRequiredError ? 600 : 500,
          }}
        >
          {showRequiredError ? est.validationMessage : est.emptyMessage}
        </div>
      );
    }
    if (!est.valid) {
      return (
        <div
          style={{
            marginTop: 4,
            fontSize: 11,
            color: '#dc2626',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <AlertCircle size={11} />
          <span>{est.errorMessage}</span>
        </div>
      );
    }
    return (
      <div
        style={{
          marginTop: 4,
          fontSize: 11,
          color: '#475569',
          background: '#f8fafc',
          border: '1px dashed #cbd5e1',
          borderRadius: 6,
          padding: '4px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 4,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, color: '#334155' }}>
          <Sparkles size={11} style={{ color: '#6366f1' }} />
          <span>AI Estimate: ~{est.rangeLabel}</span>
        </span>
        <span style={{ fontSize: 10, color: '#64748b' }}>
          {est.environmentLabel} + {est.normalizedTemperature} · Est. only
        </span>
      </div>
    );
  }

  // Default: 'callout' secondary info banner
  if (est.isEmpty) {
    return (
      <div
        style={{
          background: showRequiredError ? '#fef2f2' : '#f8fafc',
          border: `1px ${showRequiredError ? 'solid #fecaca' : 'dashed #cbd5e1'}`,
          borderRadius: 8,
          padding: '7px 10px',
          fontSize: 11.5,
          color: showRequiredError ? '#b91c1c' : '#64748b',
          fontWeight: showRequiredError ? 600 : 500,
        }}
      >
        {showRequiredError ? est.validationMessage : est.emptyMessage}
      </div>
    );
  }

  if (!est.valid) {
    return (
      <div
        style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 8,
          padding: '7px 10px',
          fontSize: 11.5,
          color: '#b91c1c',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <AlertCircle size={14} />
        <span>{est.errorMessage}</span>
      </div>
    );
  }

  return (
    <div
      style={{
        background: '#f8fafc',
        border: '1px dashed #cbd5e1',
        borderRadius: 8,
        padding: '8px 12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 11,
            fontWeight: 700,
            color: '#4338ca',
            background: '#eef2ff',
            border: '1px solid #c7d2fe',
            borderRadius: 999,
            padding: '2px 8px',
            flexShrink: 0,
          }}
        >
          <Sparkles size={11} />
          <span>AI Longevity Estimate</span>
        </span>
        <strong style={{ fontSize: 12.5, color: '#1e293b' }}>Approximately {est.rangeLabel}</strong>
        <span style={{ fontSize: 11.5, color: '#475569' }}>{est.summary}</span>
      </div>

      <span style={{ fontSize: 10.5, color: '#64748b', fontStyle: 'italic' }}>
        {est.disclaimer}
      </span>
    </div>
  );
}
