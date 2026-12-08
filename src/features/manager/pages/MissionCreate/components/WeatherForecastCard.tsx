import { OrderIcon } from '../../../components/common/OrderIcon'
import {
  rainOutlook,
  suitabilityTone,
  weatherMetric,
} from '../createMissionHelpers'
import { WeatherGlyph } from './WeatherGlyph'
import { missionCreatePageMessages } from '../MissionCreatePage.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { Dispatch, SetStateAction } from 'react'
import type { OrderMissionBrief } from '../../../types/orders'
import type { ForecastRow } from '../createMissionTypes'

export function WeatherForecastCard({
  customSchedule = false,
  showOrderLocation = true,
  onCreated,
  forecastTime,
  weatherCheckDate,
  setWeatherCheckDate,
  weatherCheckTime,
  setWeatherCheckTime,
  brief,
  forecastRows,
}: {
  customSchedule?: boolean
  showOrderLocation?: boolean
  onCreated: ((missionId: string) => void) | undefined
  forecastTime: string
  weatherCheckDate: string
  setWeatherCheckDate: Dispatch<SetStateAction<string>>
  weatherCheckTime: string
  setWeatherCheckTime: Dispatch<SetStateAction<string>>
  brief: OrderMissionBrief
  forecastRows: ForecastRow[]
}) {
  const { t, locale } = useI18n(missionCreatePageMessages)
  const manualWeather = Boolean(onCreated) || customSchedule
  const orderLocation = brief.addressText?.trim() || (brief.center
    ? `${brief.center.lat.toFixed(6)}, ${brief.center.lon.toFixed(6)}`
    : null)
  return (
    <section className="odm-or-card odm-plan-weather">
      <header className="odm-or-card-head">
        <span className="odm-or-card-title">
          <OrderIcon name="info" size={18} />
          {manualWeather ? t.weatherCheckTitle : t.weatherForecastTitle}
        </span>
        <span className="odm-or-pill odm-or-pill-blue">
          {t.weatherForecastTime(forecastTime)}
        </span>
      </header>
      <div className="odm-or-card-body">
        {showOrderLocation && orderLocation && (
          <p>
            <span className="odm-or-field-label">{t.weatherOrderLocation}</span>
            {' '}
            <strong>{orderLocation}</strong>
          </p>
        )}
        <p className="odm-or-muted odm-or-hint">
          {manualWeather ? t.weatherCheckHint : t.weatherForecastHint}
        </p>
        {manualWeather ? (
          <div className="odm-weather-check-controls">
            <label className="odm-or-field">
              <span className="odm-or-field-label">{t.weatherCheckDate}</span>
              <input
                className="odm-or-input"
                lang={locale}
                type="date"
                value={weatherCheckDate}
                onChange={(event) => setWeatherCheckDate(event.target.value)}
              />
            </label>
            <label className="odm-or-field">
              <span className="odm-or-field-label">{t.weatherCheckTime}</span>
              <input
                className="odm-or-input"
                lang={locale}
                type="time"
                value={weatherCheckTime}
                onChange={(event) => setWeatherCheckTime(event.target.value)}
              />
            </label>
          </div>
        ) : null}
        {!brief.center ? (
          <div className="odm-or-weather-empty">{t.weatherNoLocation}</div>
        ) : forecastRows.length === 0 ? (
          <div className="odm-or-weather-empty">{t.weatherNoDates}</div>
        ) : (
          <div className="odm-or-weather-list">
            {forecastRows.map((row) => (
              <div
                key={row.date}
                className={`odm-or-weather-row ${row.status === 'ready' ? suitabilityTone(row.forecast) : ''}`}
              >
                <div className="odm-or-weather-main">
                  <div className="odm-or-weather-top">
                    <div className="odm-or-weather-date">{row.label}</div>
                    <span
                      className="odm-or-weather-badge"
                      role={manualWeather ? 'status' : undefined}
                      aria-live={manualWeather ? 'polite' : undefined}
                    >
                      {row.status === 'ready'
                        ? t.weatherSuitability[
                            row.forecast.suitability ?? 'GOOD'
                          ]
                        : row.status === 'loading'
                          ? t.weatherChecking
                          : t.weatherNotReady}
                    </span>
                  </div>
                  {row.status === 'ready' ? (
                    <>
                      <div className="odm-or-weather-hero">
                        <WeatherGlyph code={row.forecast.weatherCode} />
                        <span className="odm-or-weather-label">
                          {row.forecast.weatherLabel || t.weatherUnknown}
                        </span>
                      </div>
                      <div className="odm-or-weather-metrics">
                        <div className="odm-or-weather-metric">
                          <span className="odm-or-weather-metric-label">
                            {t.weatherTemperatureLabel}
                          </span>
                          <span className="odm-or-weather-metric-value">
                            {weatherMetric(row.forecast.temperatureC, '°C')}
                          </span>
                        </div>
                        <div className="odm-or-weather-metric">
                          <span className="odm-or-weather-metric-label">
                            {t.weatherRainLabel}
                          </span>
                          <span className="odm-or-weather-metric-value">
                            {weatherMetric(
                              row.forecast.precipitationProbabilityPercent,
                              '%',
                            )}
                          </span>
                          {row.forecast.precipitationMm != null ? (
                            <span className="odm-or-weather-metric-sub">
                              {t.weatherRainAmount(
                                row.forecast.precipitationMm.toLocaleString(
                                  locale,
                                  { maximumFractionDigits: 1 },
                                ),
                              )}
                            </span>
                          ) : null}
                        </div>
                        <div className="odm-or-weather-metric">
                          <span className="odm-or-weather-metric-label">
                            {t.weatherWindLabel}
                          </span>
                          <span className="odm-or-weather-metric-value">
                            {weatherMetric(row.forecast.windSpeedKmh, ' km/h')}
                          </span>
                        </div>
                        <div className="odm-or-weather-metric">
                          <span className="odm-or-weather-metric-label">
                            {t.weatherHumidityLabel}
                          </span>
                          <span className="odm-or-weather-metric-value">
                            {weatherMetric(
                              row.forecast.relativeHumidityPercent,
                              '%',
                            )}
                          </span>
                        </div>
                      </div>
                      <p className="odm-or-weather-desc">
                        <strong>
                          {t.weatherRainOutlook[rainOutlook(row.forecast)]}
                        </strong>{' '}
                        {t.weatherRainScope(
                          row.forecast.forecastTime?.slice(11, 16) ||
                            forecastTime,
                        )}
                      </p>
                    </>
                  ) : (
                    <div className="odm-or-weather-desc">
                      {row.status === 'loading'
                        ? t.weatherLoading
                        : row.status === 'unavailable'
                          ? t.weatherUnavailable
                          : t.weatherError}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
