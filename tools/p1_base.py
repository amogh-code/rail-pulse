# Stage 1: one tidy table of stops with minutes counted from midnight (IST) of the run's start date.
import duckdb
c=duckdb.connect('work/build/base.duckdb')
c.execute("set threads=4; set memory_limit='11GB'; set TimeZone='Asia/Kolkata'")
c.execute("drop table if exists stops")
c.execute("""
create table stops as
select train_number tn, category cat, start_date d, status st, seq::smallint seq, station_code s,
 (epoch(scheduled_arrival)-epoch(start_date::timestamptz))/60 as sa,
 (epoch(scheduled_departure)-epoch(start_date::timestamptz))/60 as sd,
 (epoch(actual_arrival)-epoch(start_date::timestamptz))/60 as aa,
 (epoch(actual_departure)-epoch(start_date::timestamptz))/60 as ad,
 arrival_reported ar, departure_reported dr, run_quality q
from read_parquet('work/raw/delays/*.parquet')
order by tn, d, seq
""")
c.execute("alter table stops alter sa type integer; alter table stops alter sd type integer; alter table stops alter aa type integer; alter table stops alter ad type integer")
print(c.execute("select count(*), count(sa), count(sd), count(aa), count(ad), min(sa), max(sa) from stops").fetchall())
# internal timetable order problems
print(c.execute("""with t as (select *, lag(sd) over w psd from stops window w as (partition by tn,d order by seq))
select cat, count(*) n, sum((sa<psd)::int) back, count(distinct case when sa<psd then tn end) trains from t group by 1 order by 3 desc""").fetchall())
print(c.execute("""with t as (select *, lag(sd) over w psd, lag(s) over w ps, lead(sa) over w nsa from stops window w as (partition by tn,d order by seq))
select tn,cat,d,seq,ps,s,psd,sa,sd,nsa from t where sa<psd order by tn,d,seq limit 25""").df().to_string())
c.execute("drop table if exists names")
c.execute("create table names as select train_number tn, mode(train_name) name, mode(category) cat from read_parquet('work/raw/delays/*.parquet') group by 1")
print(c.execute("select * from names using sample 30").df().to_string())
