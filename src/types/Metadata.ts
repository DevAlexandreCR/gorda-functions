export type Metadata = {
    arrived_at: number
    start_trip_at: number
    end_trip_at: number
    route: string
    trip_fee: number | undefined
    trip_distance: number
    trip_multiplier: number | undefined
    route_quality?: {
        spikes?: number
        spike_excess_m?: number
        client?: {
            counted: number
            mock: number
            accuracy: number
            stale: number
            speed: number
            spike: number
        }
    }
}
