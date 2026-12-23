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

const hourlyFields='precipitation,snowfall,wind_speed_10m,wind_direction_10m,cloud_cover';
export const era5Source=`https://archive-api.open-meteo.com/v1/archive?latitude=52.2297&longitude=21.0122&start_date=2023-12-12&end_date=2023-12-16&hourly=${hourlyFields}&timezone=Europe%2FWarsaw&models=era5`;
export const stationSource='https://danepubliczne.imgw.pl/data/dane_pomiarowo_obserwacyjne/dane_meteorologiczne/terminowe/synop/2023/2023_375_s.zip';
export const stationSchema='https://danepubliczne.imgw.pl/data/dane_pomiarowo_obserwacyjne/dane_meteorologiczne/terminowe/synop/s_t_format.txt';
export const imgwTerms='https://danepubliczne.imgw.pl/regulations';
export const imgwCredit='Źródłem pochodzenia danych jest Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy. Dane Instytutu Meteorologii i Gospodarki Wodnej – Państwowego Instytutu Badawczego zostały przetworzone.';
export const hourlyMetadata={
  acquired:'2026-12-23',
  model:{name:'Copernicus ERA5 / Open-Meteo',grid:[52.25,21.0],units:{precipitation:'mm',snowfall:'cm',wind:'km/h',direction:'°',cloud:'%'},licence:'CC BY 4.0'},
  station:{name:'Warszawa-Okęcie',id:'352200375',position:['52°09′46″ N','20°57′40″ E'],fields:['WIDA','KRWR','FWR'],units:{visibility:'m',direction:'°',wind:'m/s'}}
};
type Hour={cet:string; precip:number; snow:number; wind:number; direction:number; cloud:number};
type StationObservation={utc:string; visibility:number; wind:number; direction:number};
type Window={model:Hour[]; station:StationObservation[]};
export const caseWeather:Partial<Record<string,Window>>={
  photo:{
    model:[{cet:'14:00',precip:0,snow:0,wind:12.1,direction:107,cloud:100},{cet:'15:00',precip:0,snow:0,wind:10.5,direction:94,cloud:100}],
    station:[{utc:'13:00',visibility:5070,wind:5,direction:106},{utc:'14:00',visibility:6256,wind:3,direction:76}],
  },
  hour:{
    model:[{cet:'21:00',precip:.1,snow:0,wind:18.1,direction:276,cloud:100},{cet:'22:00',precip:0,snow:0,wind:16.2,direction:271,cloud:100},{cet:'23:00',precip:0,snow:0,wind:15.9,direction:264,cloud:100}],
    station:[{utc:'20:00',visibility:17371,wind:4,direction:267},{utc:'21:00',visibility:12271,wind:5,direction:268},{utc:'22:00',visibility:8946,wind:5,direction:270}],
  },
};
