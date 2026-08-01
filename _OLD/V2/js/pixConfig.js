/* ============================================================================
   pixConfig.js
   ----------------------------------------------------------------------------
   Configure aqui os dados da SUA chave Pix. Eles são usados para montar o
   código Pix "Copia e Cola" (e o QR Code) real, mostrado no checkout — é
   esse código que faz o valor do pedido cair na SUA conta.

   Depois de preencher, teste fazendo um pedido de valor baixo (ex: R$ 1,00)
   e pagando de verdade pelo app do seu banco, para confirmar que está tudo
   correto antes de divulgar a loja.
   ============================================================================ */
window.PixConfig = {
  // Sua chave Pix: aleatória, CPF, CNPJ, e-mail ou telefone (formato
  // internacional, ex: +5511999999999). Copie exatamente como está
  // cadastrada no seu banco.
  chave: '+5543984283192',

  // Nome do titular/beneficiário, exatamente como deve aparecer no app do
  // banco do cliente ao escanear o código. Máximo 25 caracteres. Acentos
  // são removidos automaticamente, mas prefira já digitar sem eles.
  nomeBeneficiario: 'WESLEI DE CAMPOS JUNIOR',

  // Cidade do beneficiário (a cidade da sua conta bancária). Máximo 15
  // caracteres, sem acento.
  cidadeBeneficiario: 'ARAPONGAS'
};
