import { resolverClienteHistorico } from '../../services/clienteHistoricoService'
import { supabase } from '../../../../lib/supabaseClient';
import type {
  PropostaClienteResumo,
  PropostaEmpresa,
  PropostaPessoa,
} from '../types/propostas';

type UsuarioPerfilMinimo = {
  id: string;
  tipo_usuario: 'CORRETORA' | 'CORRETOR';
  corretora_id: string;
};


function somenteDigitos(valor: unknown): string {
  return String(valor ?? '').replace(/\D/g, '');
}

function texto(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const resultado = valor.trim();
  return resultado || null;
}

function objeto(valor: unknown): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    return {};
  }

  return valor as Record<string, unknown>;
}


function extrairPrimeiroTexto(
  dados: Record<string, unknown>,
  campos: string[],
): string | null {
  for (const campo of campos) {
    const valor = texto(dados[campo]);

    if (valor) {
      return valor;
    }
  }

  return null;
}

function extrairEndereco(
  dados: Record<string, unknown>,
): Record<string, unknown> {
  return objeto(dados.endereco);
}


async function buscarPerfilAtual(): Promise<UsuarioPerfilMinimo> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) throw authError;
  if (!user) throw new Error('Usuário não autenticado.');

  const { data, error } = await supabase
    .from('usuarios_perfis')
    .select('id,tipo_usuario,corretora_id')
    .eq('id', user.id)
    .eq('ativo', true)
    .single();

  if (error) throw error;
  if (!data) throw new Error('Perfil do usuário não encontrado.');

  return data as UsuarioPerfilMinimo;
}

function obterCorretoraId(perfil: UsuarioPerfilMinimo): string {
  return perfil.tipo_usuario === 'CORRETORA'
    ? perfil.id
    : perfil.corretora_id;
}

function mapearPessoa(
  row: Record<string, unknown>,
): PropostaClienteResumo {
  const dados = objeto(row.dados);
  const endereco = extrairEndereco(dados);

  return {
    id: String(row.id),
    tipo: 'PF',
    origem: 'CRM_PESSOA',
    nome:
      extrairPrimeiroTexto(dados, [
        'nome',
        'nome_completo',
        'nome_razao_social',
      ]) ?? 'Pessoa sem nome',
    documento: texto(row.cpf),
    corretora_id: String(row.corretora_id),
    corretor_id: String(row.corretor_id),
    telefone: extrairPrimeiroTexto(dados, [
      'telefone',
      'celular',
      'whatsapp',
    ]),
    email: extrairPrimeiroTexto(dados, ['email']),
    municipio:
      extrairPrimeiroTexto(endereco, ['municipio', 'cidade']) ??
      extrairPrimeiroTexto(dados, ['municipio', 'cidade']),
    uf:
      extrairPrimeiroTexto(endereco, ['uf', 'estado']) ??
      extrairPrimeiroTexto(dados, ['uf', 'estado']),
    cliente_id_legado: texto(row.cliente_id_legado),
  };
}

function mapearEmpresa(
  row: Record<string, unknown>,
): PropostaClienteResumo {
  const dados = objeto(row.dados);
  const endereco = extrairEndereco(dados);

  return {
    id: String(row.id),
    tipo: 'PJ',
    origem: 'CRM_EMPRESA',
    nome:
      extrairPrimeiroTexto(dados, [
        'nome_fantasia',
        'razao_social',
        'nome_razao_social',
        'nome',
      ]) ?? 'Empresa sem nome',
    documento: texto(row.cnpj),
    corretora_id: String(row.corretora_id),
    corretor_id: String(row.corretor_id),
    telefone: extrairPrimeiroTexto(dados, [
      'telefone',
      'celular',
      'whatsapp',
    ]),
    email: extrairPrimeiroTexto(dados, ['email']),
    municipio:
      extrairPrimeiroTexto(endereco, ['municipio', 'cidade']) ??
      extrairPrimeiroTexto(dados, ['municipio', 'cidade']),
    uf:
      extrairPrimeiroTexto(endereco, ['uf', 'estado']) ??
      extrairPrimeiroTexto(dados, ['uf', 'estado']),
    cliente_id_legado: texto(row.cliente_id_legado),
  };
}


export async function buscarClientesProposta(
  busca = '',
  limite = 30,
): Promise<PropostaClienteResumo[]> {
  const perfil = await buscarPerfilAtual();
  const corretoraId = obterCorretoraId(perfil);

  const termo = busca.trim();
  const documento = somenteDigitos(termo);

  if (termo.length < 2) {
    return [];
  }

  const termoLike = `%${termo}%`;

  let pessoasQuery = supabase
    .from('crm_pessoas')
    .select(
      'id,corretora_id,corretor_id,cpf,dados,cliente_id_legado',
    )
    .eq('corretora_id', corretoraId)
    .or(
      documento
        ? `cpf.ilike.%${documento}%,dados->>nome.ilike.${termoLike},dados->>nome_completo.ilike.${termoLike},dados->>nome_razao_social.ilike.${termoLike}`
        : `dados->>nome.ilike.${termoLike},dados->>nome_completo.ilike.${termoLike},dados->>nome_razao_social.ilike.${termoLike}`,
    )
    .limit(limite);

  let empresasQuery = supabase
    .from('crm_empresas')
    .select(
      'id,corretora_id,corretor_id,cnpj,dados,cliente_id_legado',
    )
    .eq('corretora_id', corretoraId)
    .or(
      documento
        ? `cnpj.ilike.%${documento}%,dados->>razao_social.ilike.${termoLike},dados->>nome_fantasia.ilike.${termoLike},dados->>nome_razao_social.ilike.${termoLike}`
        : `dados->>razao_social.ilike.${termoLike},dados->>nome_fantasia.ilike.${termoLike},dados->>nome_razao_social.ilike.${termoLike}`,
    )
    .limit(limite);

  if (perfil.tipo_usuario === 'CORRETOR') {
    pessoasQuery = pessoasQuery.eq('corretor_id', perfil.id);
    empresasQuery = empresasQuery.eq('corretor_id', perfil.id);
  }

  const [
    pessoasResult,
    empresasResult,
  ] = await Promise.all([
    pessoasQuery,
    empresasQuery,
  ]);

  if (pessoasResult.error) throw pessoasResult.error;
  if (empresasResult.error) throw empresasResult.error;

  const pessoas = (
    (pessoasResult.data ?? []) as Record<string, unknown>[]
  ).map(mapearPessoa);

  const empresas = (
    (empresasResult.data ?? []) as Record<string, unknown>[]
  ).map(mapearEmpresa);

  return [
    ...pessoas,
    ...empresas,
  ]
    .sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR'),
    )
    .slice(0, limite);
}

export async function resolverClienteProposta(
  cliente: PropostaClienteResumo,
): Promise<PropostaClienteResumo> {
  if (cliente.origem !== 'LEGADO') {
    return cliente;
  }

  const perfil = await buscarPerfilAtual();
  const encontrado = await resolverClienteHistorico(obterCorretoraId(perfil), cliente.id);
  if (!encontrado || (perfil.tipo_usuario === 'CORRETOR' && encontrado.row.corretor_id !== perfil.id)) {
    throw new Error('Cliente histórico não localizado na sua carteira do CRM.');
  }
  return encontrado.tipo === 'PF' ? mapearPessoa(encontrado.row) : mapearEmpresa(encontrado.row);
}

export async function buscarPessoaProposta(
  id: string,
): Promise<PropostaPessoa> {
  const { data, error } = await supabase
    .from('crm_pessoas')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;

  return data as PropostaPessoa;
}

export async function buscarEmpresaProposta(
  id: string,
): Promise<PropostaEmpresa> {
  const { data, error } = await supabase
    .from('crm_empresas')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;

  return data as PropostaEmpresa;
}

export async function buscarClientePropostaPorId(
  tipo: 'PF' | 'PJ',
  id: string,
): Promise<PropostaClienteResumo> {
  if (tipo === 'PF') {
    const pessoa = await buscarPessoaProposta(id);

    return mapearPessoa(
      pessoa as unknown as Record<string, unknown>,
    );
  }

  const empresa = await buscarEmpresaProposta(id);

  return mapearEmpresa(
    empresa as unknown as Record<string, unknown>,
  );
}

export interface ClienteInicialProposta {
  tipo: 'PF' | 'PJ';
  id: string;
}

function textoInicial(
  valor: unknown
): string | null {
  if (typeof valor !== 'string') return null;

  const resultado = valor.trim();

  return resultado || null;
}

function objetoInicial(
  valor: unknown
): Record<string, unknown> {
  if (
    !valor ||
    typeof valor !== 'object' ||
    Array.isArray(valor)
  ) {
    return {};
  }

  return valor as Record<string, unknown>;
}

function primeiroTextoInicial(
  dados: Record<string, unknown>,
  campos: string[]
): string | null {
  for (const campo of campos) {
    const valor = textoInicial(
      dados[campo]
    );

    if (valor) return valor;
  }

  return null;
}

export async function buscarClienteInicialProposta(
  cliente: ClienteInicialProposta
): Promise<PropostaClienteResumo> {
  if (!cliente?.id) {
    throw new Error(
      'Cliente inicial da proposta não informado.'
    );
  }

  if (cliente.tipo === 'PF') {
    const { data, error } = await supabase
      .from('crm_pessoas')
      .select(`
        id,
        corretora_id,
        corretor_id,
        cpf,
        cliente_id_legado,
        dados
      `)
      .eq('id', cliente.id)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error(
        'Pessoa vinculada à conversa não encontrada no CRM.'
      );
    }

    const dados =
      objetoInicial(data.dados);

    return {
      id: String(data.id),
      tipo: 'PF',
      origem: 'CRM_PESSOA',
      nome:
        primeiroTextoInicial(
          dados,
          [
            'nome',
            'nome_completo',
            'nome_razao_social',
          ]
        ) ?? 'Pessoa sem nome',
      documento:
        textoInicial(data.cpf),
      corretora_id:
        String(data.corretora_id),
      corretor_id:
        String(data.corretor_id ?? ''),
      telefone:
        primeiroTextoInicial(
          dados,
          [
            'telefone',
            'celular',
            'whatsapp',
          ]
        ),
      email:
        primeiroTextoInicial(
          dados,
          ['email']
        ),
      municipio:
        primeiroTextoInicial(
          objetoInicial(
            dados.endereco
          ),
          [
            'municipio',
            'cidade',
          ]
        ) ??
        primeiroTextoInicial(
          dados,
          [
            'municipio',
            'cidade',
          ]
        ),
      uf:
        primeiroTextoInicial(
          objetoInicial(
            dados.endereco
          ),
          [
            'uf',
            'estado',
          ]
        ) ??
        primeiroTextoInicial(
          dados,
          [
            'uf',
            'estado',
          ]
        ),
      cliente_id_legado:
        textoInicial(
          data.cliente_id_legado
        ),
    };
  }

  const { data, error } = await supabase
    .from('crm_empresas')
    .select(`
      id,
      corretora_id,
      corretor_id,
      cnpj,
      cliente_id_legado,
      dados
    `)
    .eq('id', cliente.id)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    throw new Error(
      'Empresa vinculada à conversa não encontrada no CRM.'
    );
  }

  const dados =
    objetoInicial(data.dados);

  return {
    id: String(data.id),
    tipo: 'PJ',
    origem: 'CRM_EMPRESA',
    nome:
      primeiroTextoInicial(
        dados,
        [
          'nome_fantasia',
          'razao_social',
          'nome',
          'nome_razao_social',
        ]
      ) ?? 'Empresa sem nome',
    documento:
      textoInicial(data.cnpj),
    corretora_id:
      String(data.corretora_id),
    corretor_id:
      String(data.corretor_id ?? ''),
    telefone:
      primeiroTextoInicial(
        dados,
        [
          'telefone',
          'celular',
          'whatsapp',
        ]
      ),
    email:
      primeiroTextoInicial(
        dados,
        ['email']
      ),
    municipio:
      primeiroTextoInicial(
        objetoInicial(
          dados.endereco
        ),
        [
          'municipio',
          'cidade',
        ]
      ) ??
      primeiroTextoInicial(
        dados,
        [
          'municipio',
          'cidade',
        ]
      ),
    uf:
      primeiroTextoInicial(
        objetoInicial(
          dados.endereco
        ),
        [
          'uf',
          'estado',
        ]
      ) ??
      primeiroTextoInicial(
        dados,
        [
          'uf',
          'estado',
        ]
      ),
    cliente_id_legado:
      textoInicial(
        data.cliente_id_legado
      ),
  };
}