// Downloaded once on 2026-12-23. ERA5-Land temperatures are gridded estimates.
// Solar events are astronomical calculations returned by Open-Meteo.
export const weatherSource='https://archive-api.open-meteo.com/v1/archive?latitude=52.2297&longitude=21.0122&start_date=2023-12-12&end_date=2023-12-16&daily=temperature_2m_min,temperature_2m_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,sunrise,sunset&timezone=Europe%2FWarsaw&models=era5_land';
export const environment:Record<string,{rise:string;set:string;low:number;high:number}>={
 '2023-12-12':{rise:'07:35',set:'15:23',low:2.6,high:4.1},
 '2023-12-13':{rise:'07:36',set:'15:23',low:.5,high:3.0},
 '2023-12-14':{rise:'07:37',set:'15:23',low:-.1,high:1.5},
 '2023-12-15':{rise:'07:38',set:'15:23',low:-2.9,high:2.2},
 '2023-12-16':{rise:'07:39',set:'15:23',low:2.2,high:5.4},
};
export const environmentMetadata={
 model:'ERA5-Land / Open-Meteo Historical Weather API', retrieved:'2026-12-23',
 timezone:'Europe/Warsaw (CET, UTC+01:00)',requested:[52.2297,21.0122],grid:[52.199997,21.0],units:'°C',licence:'CC BY 4.0'
};
