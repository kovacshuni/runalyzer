export interface StravaAthlete {
  id: number
  firstname: string
  lastname: string
  city: string
  country: string
  sex: string
  ftp: number | null
  weight: number | null
}

export interface StravaTokenResponse {
  access_token: string
  refresh_token: string
  expires_at: number
  token_type: string
  athlete: StravaAthlete
}

export interface StravaRefreshResponse {
  access_token: string
  refresh_token: string
  expires_at: number
  token_type: string
}

export interface StravaSplit {
  distance: number
  elapsed_time: number
  elevation_difference: number
  moving_time: number
  split: number
  average_speed: number
  average_grade_adjusted_speed: number | null
  average_heartrate: number | null
  pace_zone: number
}

export interface StravaLap {
  id: number
  name: string
  elapsed_time: number
  moving_time: number
  start_date: string
  distance: number
  average_speed: number
  max_speed: number
  average_heartrate: number | null
  max_heartrate: number | null
  average_cadence: number | null
  lap_index: number
  split: number
  pace_zone: number | null
}

export interface StravaBestEffort {
  id: number
  name: string
  elapsed_time: number
  moving_time: number
  start_date: string
  distance: number
  pr_rank: number | null
  achievements: Array<{ type_id: number; type: string; rank: number }>
}

export interface StravaActivitySummary {
  id: number
  name: string
  sport_type: string
  start_date: string
  start_date_local: string
  timezone: string
  distance: number
  moving_time: number
  elapsed_time: number
  total_elevation_gain: number
  average_speed: number
  max_speed: number
  average_heartrate: number | null
  max_heartrate: number | null
  average_cadence: number | null
  suffer_score: number | null
  perceived_exertion: number | null
  workout_type: number | null
  description: string | null
  gear_id: string | null
  map: { summary_polyline: string | null }
  pr_count: number
  athlete: { id: number }
}

export interface StravaActivityDetail extends StravaActivitySummary {
  splits_metric: StravaSplit[]
  laps: StravaLap[]
  best_efforts: StravaBestEffort[]
}
