"""Make a reviewed monthly weather reference from a PUBLIC town centre.
Offline builds only read the resulting private facts. Run this separately
with latitude and longitude. Never supply a lodging or an itinerary address.
"""
import datetime as dt
import json
import math
import statistics
import sys
import urllib.parse
import urllib.request


def parameters(lat, lon):
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError('Expected town coordinates')
    params = dict(latitude=round(lat,2), longitude=round(lon,2), timezone='auto',
                  start_date='1991-01-01', end_date='2020-12-31', models='era5',
                  daily='temperature_2m_max,temperature_2m_min,precipitation_sum',
                  temperature_unit='fahrenheit', precipitation_unit='mm')
    return params


def archive_url(lat, lon):
    return 'https://archive-api.open-meteo.com/v1/archive?' + urllib.parse.urlencode(parameters(lat,lon),safe=',')


def reference(lat, lon):
    params = parameters(lat, lon)
    url = archive_url(lat, lon)
    with urllib.request.urlopen(url, timeout=90) as response:
        weather = json.load(response)
    units = weather['daily_units']
    keys = ['temperature_2m_min','temperature_2m_max','precipitation_sum']
    if [units[k] for k in keys] != ['°F','°F','mm']:
        raise ValueError('Unexpected weather units')
    daily = weather['daily']
    first = dt.date.fromisoformat(params['start_date'])
    n = (dt.date.fromisoformat(params['end_date'])-first).days+1
    if len(daily['time']) != n:
        raise ValueError('Incomplete archive')
    months = [[] for _ in range(12)]
    for i,(date,lo,hi,mm) in enumerate(zip(daily['time'],*(daily[k] for k in keys),strict=True)):
        d = first+dt.timedelta(days=i)
        if date != d.isoformat() or not all(type(x) in (float,int) and math.isfinite(x) for x in (lo,hi,mm)) or lo>hi or mm<0:
            raise ValueError('Incomplete weather row '+date)
        months[d.month-1].append((lo,hi,100 if mm>=1 else 0))
    return dict(lat=params['latitude'],lon=params['longitude'],archive=url,
                monthly=[[round(statistics.mean(column)) for column in zip(*month)] for month in months])


if __name__ == '__main__':
    print(json.dumps(reference(float(sys.argv[1]),float(sys.argv[2]))))
