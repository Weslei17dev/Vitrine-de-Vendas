/* ============================================================================
   pixPayload.js
   ----------------------------------------------------------------------------
   Monta um código Pix "Copia e Cola" válido, no padrão EMV® QR Code definido
   pelo Banco Central (o mesmo formato usado por qualquer banco ou carteira
   digital). Recebe a chave Pix, o nome/cidade do beneficiário, o valor do
   pedido e um identificador (txid), e devolve a string pronta para virar
   QR Code ou ser copiada e colada no app do banco.

   Não depende de nenhum outro módulo do projeto — pode ser reaproveitado
   em qualquer lugar que precise gerar um código Pix.
   ============================================================================ */

(function (global) {
  'use strict';

  // Monta um campo no formato TLV (Tag-Length-Value) usado pelo padrão EMV.
  function tlv(id, value) {
    const length = String(value.length).padStart(2, '0');
    return `${id}${length}${value}`;
  }

  // Remove acentos e caracteres inválidos, deixando só o que o padrão Pix aceita.
  function sanitize(str, maxLen) {
    const clean = String(str || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove acentos
      .replace(/[^A-Za-z0-9 ]/g, '')
      .toUpperCase()
      .trim()
      .slice(0, maxLen);
    return clean || '-';
  }

  // CRC16/CCITT-FFFF: checksum final exigido no fim de todo código Pix.
  function crc16(payload) {
    let crc = 0xffff;
    for (let i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  /**
   * Gera o código Pix "Copia e Cola".
   * @param {Object} params
   * @param {string} params.chave - Chave Pix do recebedor.
   * @param {string} params.nome - Nome do beneficiário (máx. 25 caracteres).
   * @param {string} params.cidade - Cidade do beneficiário (máx. 15 caracteres).
   * @param {number} params.valor - Valor da cobrança (ex: 129.90).
   * @param {string} params.txid - Identificador do pedido (só letras/números, máx. 25).
   * @returns {string} código Pix pronto, já com o CRC16 no final.
   */
  function build({ chave, nome, cidade, valor, txid }) {
    const merchantAccount =
      tlv('00', 'br.gov.bcb.pix') +
      tlv('01', String(chave || '').trim());

    const txidClean = String(txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    const additionalData = tlv('05', txidClean);

    let payload =
      tlv('00', '01') +                                 // Payload Format Indicator
      tlv('26', merchantAccount) +                       // Informações da conta Pix
      tlv('52', '0000') +                                // Merchant Category Code
      tlv('53', '986') +                                 // Moeda (986 = BRL)
      tlv('54', Number(valor || 0).toFixed(2)) +          // Valor da cobrança
      tlv('58', 'BR') +                                   // País
      tlv('59', sanitize(nome, 25)) +                     // Nome do beneficiário
      tlv('60', sanitize(cidade, 15)) +                   // Cidade do beneficiário
      tlv('62', additionalData);                          // Identificador (txid)

    payload += '6304'; // Tag + tamanho do CRC (calculado sobre tudo até aqui)
    payload += crc16(payload);
    return payload;
  }

  global.PixPayload = { build };
})(window);
