-- 20240814_e_contracts.sql の戻し。電子契約の4つの表と中身（契約書・同意・記録）がすべて消えます。
-- 実際の契約を1通でも結んだあとは流さないでください。先に中身を書き出して保管すること。
drop table if exists public.e_contract_events, public.e_contract_consents, public.e_contract_parties, public.e_contracts cascade;
drop function if exists public.e_contracts_guard();
drop function if exists public.e_contract_parties_guard();
drop function if exists public.e_contract_consents_guard();
drop function if exists public.e_contract_events_guard();
