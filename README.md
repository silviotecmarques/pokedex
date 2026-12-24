# Pokédex — Explorador 2.0

Aplicação web de fãs, em português, para consultar Pokémon por nome ou número usando a [PokéAPI](https://pokeapi.co/).

## Recursos

- Interface responsiva, com navegação por teclado e mensagens de estado.
- Imagem, tipos, altura, peso, XP base, habilidades e atributos com barras.
- Navegação anterior/próximo e atalhos para espécies iniciais.
- Favoritos locais persistidos no navegador (até 100).
- Cache de consultas na sessão e tratamento de buscas inválidas, falhas HTTP e timeout.

## Como executar

Não exige instalação de dependências nem chave de API. Na raiz do projeto, execute:

```sh
python -m http.server 8000
```

Abra `http://localhost:8000`. É necessária internet para consultas reais; o navegador guarda favoritos, não o catálogo completo.

## Testes

Execute `node --test tests/pokedex.test.cjs` (Node.js 18 ou superior). Os testes usam DOM e respostas HTTP simulados para validar a lógica de busca, navegação, favoritos, erros, cache e proteção contra respostas atrasadas. A API é um serviço externo; a disponibilidade depende do provedor.

Projeto educacional não oficial. Pokémon pertence aos respectivos titulares; dados e sprites são fornecidos pela PokéAPI.
