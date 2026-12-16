import { supabase } from '../../../lib/supabaseClient'

/** Resolve identificadores históricos sem acessar a tabela antiga. RLS permanece ativa. */
export async function resolverClienteHistorico(corretoraId: string, id: string) {
  if (!corretoraId || !id) return null
  const [pf, pj] = await Promise.all([
    supabase.from('crm_pessoas').select('id,corretora_id,corretor_id,cpf,dados,classificacao,cliente_id_legado').eq('corretora_id', corretoraId).eq('cliente_id_legado', id).limit(2),
    supabase.from('crm_empresas').select('id,corretora_id,corretor_id,cnpj,dados,dados_api_cnpj,classificacao,cliente_id_legado').eq('corretora_id', corretoraId).eq('cliente_id_legado', id).limit(2),
  ])
  if (pf.error) throw pf.error
  if (pj.error) throw pj.error
  const pessoas = pf.data ?? []
  const empresas = pj.data ?? []
  if (pessoas.length + empresas.length > 1) throw new Error('Identificador histórico ambíguo. Verifique o cadastro no CRM.')
  if (pessoas.length) return { tipo: 'PF' as const, row: pessoas[0] }
  if (empresas.length) return { tipo: 'PJ' as const, row: empresas[0] }
  return null
}
