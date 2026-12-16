import nodemailer from 'nodemailer'
import type { CompanyConfig } from '@/lib/company-types'
import type { CartQuoteItem } from '@/lib/cart-quote'
import { escapeHtml } from '@/lib/rfq/template'
import type { SpamScore } from '@/lib/rfq-spam'

// Create reusable transporter
function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    // Improve deliverability
    tls: {
      rejectUnauthorized: false,
    },
    // Add connection pooling
    pool: true,
    maxConnections: 1,
    maxMessages: 3,
  })
}

interface OrderCustomerDetails {
  customerName: string
  customerEmail: string
  customerPhone: string
  companyName: string
  vatId: string
  address: string
  city: string
  postalCode: string
  country: string
  department?: string
  subtotal: number
  discount: number
  logisticFee: number
  logisticLabel: string
  total: number
  showPrices: boolean
}

interface OrderEmailOptions {
  to: string
  orderNumber: string
  customerName: string
  pdfBuffer: Buffer
  company?: CompanyConfig | null
  orderDetails?: OrderCustomerDetails
}

interface WelcomeEmailOptions {
  to: string
  name: string
  company?: CompanyConfig | null
}

interface MagicLinkEmailOptions {
  to: string
  url: string
  company?: CompanyConfig | null
}

interface SupplierEmailOptions {
  to: string
  supplierCompanyName: string
  supplierContactName: string
  supplierEmail: string
  supplierPhone: string
  notes: string
  fileBuffer: Buffer
  fileName: string
  company?: CompanyConfig | null
}

/** The only service mailbox: receives the admin copy of every order (adoris-rfq reads it). */
const CENTRAL_ORDER_EMAIL = 'info@adorisgroup.com'

/**
 * Marks a website form submission for the info@ inbox admin (adoris-rfq): which brand site it came
 * from and which form. Form mail goes from info@ to info@, so without these the admin files it as
 * our own outgoing/internal mail. Header values stay ASCII.
 */
export function siteFormHeaders(company: CompanyConfig | null | undefined, form: 'rfq' | 'supplier' | 'order') {
  return {
    'X-Adoris-Brand': company?.slug || 'unknown',
    'X-Adoris-Site': company?.domain || new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').hostname,
    'X-Adoris-Form': form,
  }
}

// Email template helpers
const getEmailHeader = (company?: CompanyConfig | null) => {
  const companyName = company?.name || process.env.EMAIL_FROM_NAME || 'Medical Equipment Store'
  return `
  <div style="background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); padding: 30px; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 28px;">${companyName}</h1>
    <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">Medical Equipment & Laboratory Solutions</p>
  </div>
`
}

const getEmailFooter = (company?: CompanyConfig | null) => {
  const companyName = company?.name || process.env.EMAIL_FROM_NAME || ''
  const companyAddress = company?.address || ''
  const companyEmail = company?.email || process.env.EMAIL_FROM || ''
  return `
  <div style="background: #f5f5f5; padding: 20px; margin-top: 30px; text-align: center; color: #666;">
    <p style="margin: 5px 0;">${companyName}</p>
    <p style="margin: 5px 0;">${companyAddress}</p>
    <p style="margin: 5px 0;">Email: <a href="mailto:${companyEmail}" style="color: #20a895;">${companyEmail}</a></p>
    <p style="margin: 15px 0 5px 0; font-size: 12px; color: #999;">
      © ${new Date().getFullYear()} ${companyName}. All rights reserved.
    </p>
  </div>
`
}

// Send order confirmation email
export async function sendOrderConfirmationEmail({
  to,
  orderNumber,
  customerName,
  pdfBuffer,
  company,
  orderDetails,
}: OrderEmailOptions) {
  try {
    const transporter = createTransporter()
    
    // Get company data — no hardcoded Adoris fallbacks
    const companyName = company?.name || process.env.EMAIL_FROM_NAME || ''
    const companyEmail = company?.email || process.env.EMAIL_FROM || ''
    const companyPhone = company?.phone || ''
    const companyAddress = company?.address || ''
    const companyDomain = company?.domain || new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').hostname

    const formatMoney = (n: number) => `€${Number(n || 0).toFixed(2)}`
    const fullAddress = orderDetails
      ? [orderDetails.address, orderDetails.city, orderDetails.postalCode, orderDetails.country]
          .filter(Boolean)
          .join(', ')
      : ''

    // Generate text version for better deliverability
    const textVersion = `
Order Confirmation - ${orderNumber}

Dear ${customerName},

Your order has been successfully received and is now being processed.

Order Number: ${orderNumber}
${orderDetails?.showPrices ? `
Order Total: ${formatMoney(orderDetails.total)}
${orderDetails.logisticFee > 0 ? `${orderDetails.logisticLabel}: ${formatMoney(orderDetails.logisticFee)}\n` : ''}` : ''}
What Happens Next:
1. Review Order Confirmation - Check the attached PDF for complete order details
2. Payment Instructions - Detailed payment information will follow in a separate email
3. Order Fulfillment - Expected delivery: 4-7 weeks after payment confirmation

Important: All products are available by order only and sourced from European manufacturers. Delivery time may vary based on availability.

Need Help?
Our team is ready to assist you with any questions about your order.
Email: ${companyEmail}
${companyPhone ? `Phone: ${companyPhone}\n` : ''}Available: Monday-Friday, 9:00 AM - 6:00 PM EET

Thank you for choosing ${companyName},
Your Trusted Medical Equipment Partner

${companyName}
${companyAddress || ''}
${companyPhone ? `Phone: ${companyPhone}\n` : ''}Email: ${companyEmail}

© ${new Date().getFullYear()} ${companyName}. All rights reserved.
    `.trim()

    const customerHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Order Confirmation</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Arial, sans-serif; background: #f4f4f4;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background: #f4f4f4; padding: 40px 20px;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1);">
                  
                  <!-- Header with Success Badge -->
                  <tr>
                    <td style="background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); padding: 50px 40px; text-align: center;">
                      <div style="background: white; border-radius: 50%; width: 80px; height: 80px; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 15px rgba(0,0,0,0.2);">
                        <span style="font-size: 48px;">✅</span>
                      </div>
                      <h1 style="color: white; margin: 0; font-size: 32px; font-weight: bold;">Order Confirmed!</h1>
                      <p style="color: rgba(255,255,255,0.95); margin: 12px 0 0 0; font-size: 18px;">Thank you for your order, ${customerName}</p>
                    </td>
                  </tr>

                  <!-- Order Number Highlight -->
                  <tr>
                    <td style="padding: 40px 40px 30px 40px; background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);">
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center">
                            <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;">Order Number</p>
                            <p style="margin: 0; color: #1a8c7c; font-size: 32px; font-weight: bold; letter-spacing: 2px;">${orderNumber}</p>
                            ${orderDetails?.showPrices ? `<p style="margin: 12px 0 0 0; color: #374151; font-size: 16px;">Total: <strong>${formatMoney(orderDetails.total)}</strong></p>` : ''}
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- Main Content -->
                  <tr>
                    <td style="padding: 40px 40px;">
                      <p style="font-size: 17px; line-height: 1.7; color: #333; margin: 0 0 25px 0;">
                        Your order has been successfully received and is now being processed. We'll keep you updated on the progress.
                      </p>

                      ${orderDetails?.logisticFee && orderDetails.logisticFee > 0 ? `
                      <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 20px; border-radius: 8px; margin: 0 0 25px 0;">
                        <p style="margin: 0; color: #92400e; font-size: 14px; line-height: 1.6;">
                          <strong>${orderDetails.logisticLabel}:</strong> ${formatMoney(orderDetails.logisticFee)}
                          (orders below €5,000)
                        </p>
                      </div>
                      ` : ''}

                      <!-- Status Timeline -->
                      <div style="background: #f9fafb; border-radius: 10px; padding: 30px; margin: 30px 0;">
                        <h3 style="margin: 0 0 25px 0; color: #1a8c7c; font-size: 20px; text-align: center;">Order Processing Timeline</h3>
                        
                        <table width="100%" cellpadding="0" cellspacing="0">
                          <tr>
                            <td width="25%" style="text-align: center; padding: 10px;">
                              <div style="width: 50px; height: 50px; border-radius: 50%; background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); margin: 0 auto 10px; display: flex; align-items: center; justify-content: center;">
                                <span style="color: white; font-size: 24px; font-weight: bold;">1</span>
                              </div>
                              <p style="margin: 0; font-size: 13px; color: #1a8c7c; font-weight: 600;">Order Received</p>
                              <p style="margin: 5px 0 0 0; font-size: 11px; color: #6b7280;">Now</p>
                            </td>
                            <td width="25%" style="text-align: center; padding: 10px;">
                              <div style="width: 50px; height: 50px; border-radius: 50%; background: #e5e7eb; margin: 0 auto 10px; display: flex; align-items: center; justify-content: center;">
                                <span style="color: #6b7280; font-size: 24px; font-weight: bold;">2</span>
                              </div>
                              <p style="margin: 0; font-size: 13px; color: #6b7280; font-weight: 600;">Payment</p>
                              <p style="margin: 5px 0 0 0; font-size: 11px; color: #9ca3af;">Awaiting</p>
                            </td>
                            <td width="25%" style="text-align: center; padding: 10px;">
                              <div style="width: 50px; height: 50px; border-radius: 50%; background: #e5e7eb; margin: 0 auto 10px; display: flex; align-items: center; justify-content: center;">
                                <span style="color: #6b7280; font-size: 24px; font-weight: bold;">3</span>
                              </div>
                              <p style="margin: 0; font-size: 13px; color: #6b7280; font-weight: 600;">Processing</p>
                              <p style="margin: 5px 0 0 0; font-size: 11px; color: #9ca3af;">Pending</p>
                            </td>
                            <td width="25%" style="text-align: center; padding: 10px;">
                              <div style="width: 50px; height: 50px; border-radius: 50%; background: #e5e7eb; margin: 0 auto 10px; display: flex; align-items: center; justify-content: center;">
                                <span style="color: #6b7280; font-size: 24px; font-weight: bold;">4</span>
                              </div>
                              <p style="margin: 0; font-size: 13px; color: #6b7280; font-weight: 600;">Delivery</p>
                              <p style="margin: 5px 0 0 0; font-size: 11px; color: #9ca3af;">4-7 weeks</p>
                            </td>
                          </tr>
                        </table>
                      </div>

                      <!-- Next Steps -->
                      <div style="background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-left: 4px solid #3b82f6; padding: 25px; border-radius: 8px; margin: 30px 0;">
                        <h3 style="margin: 0 0 15px 0; color: #1e40af; font-size: 18px;">📋 What Happens Next?</h3>
                        <table width="100%" cellpadding="0" cellspacing="0">
                          <tr>
                            <td style="padding: 8px 0;">
                              <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                  <td width="30" valign="top">
                                    <span style="font-size: 20px;">📄</span>
                                  </td>
                                  <td style="color: #1e3a8a; font-size: 14px; line-height: 1.6;">
                                    <strong>Review Order Confirmation</strong><br/>
                                    <span style="color: #475569;">Check the attached PDF for complete order details</span>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding: 8px 0;">
                              <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                  <td width="30" valign="top">
                                    <span style="font-size: 20px;">💳</span>
                                  </td>
                                  <td style="color: #1e3a8a; font-size: 14px; line-height: 1.6;">
                                    <strong>Payment Instructions</strong><br/>
                                    <span style="color: #475569;">Detailed payment information will follow in a separate email</span>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding: 8px 0;">
                              <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                  <td width="30" valign="top">
                                    <span style="font-size: 20px;">🚚</span>
                                  </td>
                                  <td style="color: #1e3a8a; font-size: 14px; line-height: 1.6;">
                                    <strong>Order Fulfillment</strong><br/>
                                    <span style="color: #475569;">Expected delivery: 4-7 weeks after payment confirmation</span>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </div>

                      <!-- Important Notice -->
                      <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 20px; border-radius: 8px; margin: 30px 0;">
                        <p style="margin: 0; color: #92400e; font-size: 14px; line-height: 1.6;">
                          <strong>⚠️ Important:</strong> All products are available by order only and sourced from European manufacturers. Delivery time may vary based on availability.
                        </p>
                      </div>

                      <!-- Contact Section -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin: 35px 0 20px 0;">
                        <tr>
                          <td style="padding: 25px; background: #f9fafb; border-radius: 8px; border: 1px solid #e5e7eb;">
                            <h3 style="margin: 0 0 12px 0; color: #1a8c7c; font-size: 18px;">Need Help?</h3>
                            <p style="margin: 0; color: #555; font-size: 14px; line-height: 1.6;">
                              Our team is ready to assist you with any questions about your order.
                            </p>
                            <p style="margin: 12px 0 0 0; color: #555; font-size: 14px;">
                              📧 Email: <a href="mailto:${companyEmail}" style="color: #20a895; text-decoration: none; font-weight: 600;">${companyEmail}</a><br/>
                              ${companyPhone ? `📞 Phone: <a href="tel:${companyPhone}" style="color: #20a895; text-decoration: none; font-weight: 600;">${companyPhone}</a><br/>` : ''}
                              Available: Monday-Friday, 9:00 AM - 6:00 PM EET
                            </p>
                          </td>
                        </tr>
                      </table>

                      <p style="font-size: 16px; color: #555; margin: 35px 0 0 0; line-height: 1.6;">
                        Thank you for choosing ${companyName},<br/>
                        <strong style="color: #1a8c7c; font-size: 18px;">Your Trusted Medical Equipment Partner</strong>
                      </p>
                    </td>
                  </tr>

                  <!-- Footer -->
                  <tr>
                    <td style="background: #f9fafb; padding: 35px 40px; border-top: 1px solid #e5e7eb;">
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center">
                            <p style="margin: 0 0 8px 0; color: #374151; font-size: 14px; font-weight: 600;">${companyName}</p>
                            ${companyAddress ? `<p style="margin: 0 0 4px 0; color: #6b7280; font-size: 13px;">${companyAddress}</p>` : ''}
                            ${companyPhone ? `<p style="margin: 0 0 12px 0; color: #6b7280; font-size: 13px;">Phone: ${companyPhone}</p>` : ''}
                            <p style="margin: 0; color: #6b7280; font-size: 13px;">
                              Email: <a href="mailto:${companyEmail}" style="color: #20a895; text-decoration: none;">${companyEmail}</a>
                            </p>
                            <p style="margin: 15px 0 0 0; color: #9ca3af; font-size: 12px;">
                              © ${new Date().getFullYear()} ${companyName}. All rights reserved.
                            </p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `

    const adminContactBlock = orderDetails
      ? `
Customer Contact Details:
Name: ${orderDetails.customerName}
Email: ${orderDetails.customerEmail}
Phone: ${orderDetails.customerPhone || 'N/A'}
Company: ${orderDetails.companyName || 'N/A'}
VAT ID: ${orderDetails.vatId || 'N/A'}
${orderDetails.department ? `Department: ${orderDetails.department}\n` : ''}Address: ${fullAddress || 'N/A'}

Order Summary:
${orderDetails.showPrices ? `Subtotal: ${formatMoney(orderDetails.subtotal)}
${orderDetails.discount > 0 ? `Discount: -${formatMoney(orderDetails.discount)}\n` : ''}${orderDetails.logisticFee > 0 ? `${orderDetails.logisticLabel}: ${formatMoney(orderDetails.logisticFee)}\n` : ''}Total: ${formatMoney(orderDetails.total)}` : 'Total: Price on Request'}
`
      : `Customer: ${customerName}\nEmail: ${to}\n`

    const adminTextVersion = `
New Order: ${orderNumber}

${adminContactBlock}

A PDF invoice is attached.
    `.trim()

    const adminHtml = orderDetails
      ? `
        <!DOCTYPE html>
        <html>
        <head><meta charset="UTF-8"><title>New Order ${orderNumber}</title></head>
        <body style="margin:0;padding:0;font-family:'Helvetica Neue',Arial,sans-serif;background:#f4f4f4;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:40px 20px;">
            <tr><td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background:white;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.1);">
                <tr>
                  <td style="background:linear-gradient(135deg,#1a8c7c 0%,#20a895 100%);padding:30px 40px;text-align:center;">
                    <h1 style="color:white;margin:0;font-size:24px;">New Order Received</h1>
                    <p style="color:rgba(255,255,255,0.95);margin:10px 0 0 0;font-size:18px;font-weight:bold;">${orderNumber}</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:30px 40px;">
                    <h2 style="margin:0 0 16px 0;color:#1a8c7c;font-size:18px;">Customer Contact Details</h2>
                    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#333;background:#f9fafb;border-radius:8px;border-left:4px solid #1a8c7c;">
                      <tr><td style="padding:10px 16px;font-weight:bold;width:140px;">Name</td><td style="padding:10px 16px;">${orderDetails.customerName}</td></tr>
                      <tr><td style="padding:10px 16px;font-weight:bold;">Email</td><td style="padding:10px 16px;"><a href="mailto:${orderDetails.customerEmail}" style="color:#20a895;">${orderDetails.customerEmail}</a></td></tr>
                      <tr><td style="padding:10px 16px;font-weight:bold;">Phone</td><td style="padding:10px 16px;">${orderDetails.customerPhone || 'N/A'}</td></tr>
                      <tr><td style="padding:10px 16px;font-weight:bold;">Company</td><td style="padding:10px 16px;">${orderDetails.companyName || 'N/A'}</td></tr>
                      <tr><td style="padding:10px 16px;font-weight:bold;">VAT ID</td><td style="padding:10px 16px;">${orderDetails.vatId || 'N/A'}</td></tr>
                      ${orderDetails.department ? `<tr><td style="padding:10px 16px;font-weight:bold;">Department</td><td style="padding:10px 16px;">${orderDetails.department}</td></tr>` : ''}
                      <tr><td style="padding:10px 16px;font-weight:bold;">Address</td><td style="padding:10px 16px;">${fullAddress || 'N/A'}</td></tr>
                    </table>

                    <h2 style="margin:28px 0 16px 0;color:#1a8c7c;font-size:18px;">Order Totals</h2>
                    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#333;">
                      ${orderDetails.showPrices ? `
                      <tr><td style="padding:6px 0;">Subtotal</td><td style="padding:6px 0;text-align:right;">${formatMoney(orderDetails.subtotal)}</td></tr>
                      ${orderDetails.discount > 0 ? `<tr><td style="padding:6px 0;">Discount</td><td style="padding:6px 0;text-align:right;">-${formatMoney(orderDetails.discount)}</td></tr>` : ''}
                      ${orderDetails.logisticFee > 0 ? `<tr><td style="padding:6px 0;">${orderDetails.logisticLabel}</td><td style="padding:6px 0;text-align:right;">${formatMoney(orderDetails.logisticFee)}</td></tr>` : ''}
                      <tr><td style="padding:12px 0 0 0;font-weight:bold;font-size:16px;border-top:2px solid #111;">Total</td><td style="padding:12px 0 0 0;text-align:right;font-weight:bold;font-size:16px;border-top:2px solid #111;">${formatMoney(orderDetails.total)}</td></tr>
                      ` : `
                      <tr><td style="padding:6px 0;font-weight:bold;">Total</td><td style="padding:6px 0;text-align:right;">Price on Request</td></tr>
                      `}
                    </table>
                    <p style="margin:24px 0 0 0;color:#666;font-size:13px;">Full order details are in the attached PDF.</p>
                  </td>
                </tr>
              </table>
            </td></tr>
          </table>
        </body>
        </html>
      `
      : customerHtml

    const mailOptions = {
      from: `${process.env.EMAIL_FROM_NAME || companyName} <${process.env.EMAIL_FROM}>`,
      to,
      replyTo: companyEmail,
      subject: `Order Confirmation - ${orderNumber}`,
      text: textVersion,
      html: customerHtml,
      attachments: [
        {
          filename: `Order-${orderNumber}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
      // Add headers to improve deliverability
      headers: {
        'Message-ID': `<${orderNumber}-${Date.now()}@${companyDomain}>`,
        'X-Mailer': 'Next.js Email System',
        'X-Priority': '1',
        'Importance': 'high',
        'List-Unsubscribe': `<mailto:${companyEmail}?subject=Unsubscribe>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }

    await transporter.sendMail(mailOptions)

    const adminMailBase = {
      from: mailOptions.from,
      replyTo: orderDetails?.customerEmail || to,
      text: adminTextVersion,
      html: adminHtml,
      attachments: mailOptions.attachments,
    }

    // Send copy to company email (supplier notification) with customer details in body
    if (companyEmail) {
      await transporter.sendMail({
        ...adminMailBase,
        to: companyEmail,
        subject: `New Order: ${orderNumber} - ${customerName}`,
        headers: {
          ...mailOptions.headers,
          ...siteFormHeaders(company, 'order'),
          'Message-ID': `<${orderNumber}-internal-${Date.now()}@${companyDomain}>`,
        },
      })
    }

    // Central copy of every order from every site to the one service mailbox (unless it already got it above)
    if (companyEmail?.trim().toLowerCase() !== CENTRAL_ORDER_EMAIL) {
      await transporter.sendMail({
        ...adminMailBase,
        to: CENTRAL_ORDER_EMAIL,
        subject: `New Order: ${orderNumber} - ${customerName} [${companyName}]`,
        headers: {
          ...mailOptions.headers,
          ...siteFormHeaders(company, 'order'),
          'Message-ID': `<${orderNumber}-central-${Date.now()}@${companyDomain}>`,
        },
      })
    }

    return { success: true }
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Error sending order confirmation email:', error)
    }
    return { success: false, error }
  }
}

// Send welcome email after registration
export async function sendWelcomeEmail({ to, name, company }: WelcomeEmailOptions) {
  try {
    const transporter = createTransporter()
    const companyName = company?.name || process.env.EMAIL_FROM_NAME || 'Medical Equipment Store'
    const companyEmail = company?.email || process.env.EMAIL_FROM || ''
    const companyAddress = company?.address || ''

    await transporter.sendMail({
      from: `${process.env.EMAIL_FROM_NAME || companyName} <${process.env.EMAIL_FROM}>`,
      to,
      subject: `Welcome to ${companyName}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Welcome to ${companyName}</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Arial, sans-serif; background: #f4f4f4;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background: #f4f4f4; padding: 40px 20px;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1);">
                  
                  <!-- Header with Gradient -->
                  <tr>
                    <td style="background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); padding: 50px 40px; text-align: center;">
                      <h1 style="color: white; margin: 0; font-size: 36px; font-weight: bold;">Welcome!</h1>
                      <p style="color: rgba(255,255,255,0.95); margin: 12px 0 0 0; font-size: 18px;">${companyName} — Your medical equipment partner</p>
                    </td>
                  </tr>

                  <!-- Main Content -->
                  <tr>
                    <td style="padding: 50px 40px;">
                      <h2 style="color: #1a8c7c; margin: 0 0 20px 0; font-size: 28px;">Hi ${name}!</h2>
                      
                      <p style="font-size: 17px; line-height: 1.7; color: #333; margin: 0 0 25px 0;">
                        Thank you for joining <strong style="color: #20a895;">${companyName}</strong>. Your account has been successfully created, and you're now part of our professional medical equipment network.
                      </p>

                      <!-- Features Grid -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin: 35px 0;">
                        <tr>
                          <td style="padding-right: 15px; width: 50%;">
                            <div style="background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); padding: 25px; border-radius: 10px; border-left: 4px solid #20a895;">
                              <h3 style="margin: 0 0 10px 0; color: #1a8c7c; font-size: 18px;">Extensive Catalog</h3>
                              <p style="margin: 0; color: #555; font-size: 14px; line-height: 1.6;">
                                Browse medical equipment from top European manufacturers
                              </p>
                            </div>
                          </td>
                          <td style="padding-left: 15px; width: 50%;">
                            <div style="background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); padding: 25px; border-radius: 10px; border-left: 4px solid #20a895;">
                              <h3 style="margin: 0 0 10px 0; color: #1a8c7c; font-size: 18px;">Volume Discounts</h3>
                              <p style="margin: 0; color: #555; font-size: 14px; line-height: 1.6;">
                                Competitive B2B pricing on bulk orders
                              </p>
                            </div>
                          </td>
                        </tr>
                        <tr><td colspan="2" style="padding: 15px 0;"></td></tr>
                        <tr>
                          <td style="padding-right: 15px; width: 50%;">
                            <div style="background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); padding: 25px; border-radius: 10px; border-left: 4px solid #20a895;">
                              <h3 style="margin: 0 0 10px 0; color: #1a8c7c; font-size: 18px;">Bulk Orders</h3>
                              <p style="margin: 0; color: #555; font-size: 14px; line-height: 1.6;">
                                Quick SKU-based ordering for large procurement needs
                              </p>
                            </div>
                          </td>
                          <td style="padding-left: 15px; width: 50%;">
                            <div style="background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); padding: 25px; border-radius: 10px; border-left: 4px solid #20a895;">
                              <h3 style="margin: 0 0 10px 0; color: #1a8c7c; font-size: 18px;">Fast Delivery</h3>
                              <p style="margin: 0; color: #555; font-size: 14px; line-height: 1.6;">
                                4-7 weeks delivery from European suppliers
                              </p>
                            </div>
                          </td>
                        </tr>
                      </table>

                      <!-- CTA Button -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin: 40px 0;">
                        <tr>
                          <td align="center">
                            <a href="${process.env.NEXTAUTH_URL}" 
                               style="display: inline-block; background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); 
                                      color: white; padding: 18px 50px; text-decoration: none; border-radius: 8px; 
                                      font-weight: bold; font-size: 18px; box-shadow: 0 4px 15px rgba(32, 168, 149, 0.3);">
                              Start Shopping Now
                            </a>
                          </td>
                        </tr>
                      </table>

                      ${companyEmail ? `
                      <!-- Help Section -->
                      <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 20px; border-radius: 8px; margin: 30px 0;">
                        <p style="margin: 0; color: #92400e; font-size: 14px; line-height: 1.6;">
                          <strong>Need Help?</strong><br/>
                          Our team is here to assist you. 
                          Contact us at <a href="mailto:${companyEmail}" style="color: #20a895; text-decoration: none; font-weight: bold;">${companyEmail}</a>
                        </p>
                      </div>
                      ` : ''}

                      <p style="font-size: 16px; color: #555; margin: 35px 0 0 0; line-height: 1.6;">
                        Best regards,<br/>
                        <strong style="color: #1a8c7c; font-size: 18px;">The ${companyName} Team</strong>
                      </p>
                    </td>
                  </tr>

                  <!-- Footer -->
                  <tr>
                    <td style="background: #f9fafb; padding: 35px 40px; border-top: 1px solid #e5e7eb;">
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center">
                            <p style="margin: 0 0 8px 0; color: #374151; font-size: 14px; font-weight: 600;">${companyName}</p>
                            ${companyAddress ? `<p style="margin: 0 0 4px 0; color: #6b7280; font-size: 13px;">${companyAddress}</p>` : ''}
                            ${companyEmail ? `<p style="margin: 0; color: #6b7280; font-size: 13px;">Email: <a href="mailto:${companyEmail}" style="color: #20a895; text-decoration: none;">${companyEmail}</a></p>` : ''}
                            <p style="margin: 15px 0 0 0; color: #9ca3af; font-size: 12px;">
                              &copy; ${new Date().getFullYear()} ${companyName}. All rights reserved.
                            </p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `,
    })

          return { success: true }
        } catch (error) {
          if (process.env.NODE_ENV === 'development') {
            console.error('Error sending welcome email:', error)
          }
          return { success: false, error }
        }
}

// Send magic link email
export async function sendMagicLinkEmail({ to, url, company }: MagicLinkEmailOptions) {
  try {
    const transporter = createTransporter()

    // Get company data — no hardcoded fallbacks
    const companyName = company?.name || process.env.EMAIL_FROM_NAME || ''
    const companyEmail = company?.email || process.env.EMAIL_FROM || ''
    const companyDomain = company?.domain || new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').hostname

    const textVersion = `
Sign in to ${companyName}

Click the link below to sign in to your ${companyName} account:

${url}

Or copy and paste this URL into your browser:
${url}

Security Note: This link will expire in 24 hours. If you didn't request this email, you can safely ignore it.

Need help? Contact us at ${companyEmail}

Best regards,
${companyName} Team
    `.trim()

    await transporter.sendMail({
      from: `${process.env.EMAIL_FROM_NAME || companyName} <${process.env.EMAIL_FROM}>`,
      to,
      replyTo: companyEmail,
      subject: `Sign in to ${companyName}`,
      text: textVersion,
      html: `
        ${getEmailHeader(company)}
        <div style="padding: 30px; background: white;">
          <h2 style="color: #1a8c7c; margin-top: 0;">Sign in to your account</h2>
          <p style="font-size: 16px; line-height: 1.6; color: #333;">
            Click the button below to sign in to your ${companyName} account.
          </p>
          <div style="text-align: center; margin: 40px 0;">
            <a href="${url}" 
               style="display: inline-block; background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); 
                      color: white; padding: 15px 40px; text-decoration: none; border-radius: 5px; 
                      font-weight: bold; font-size: 16px;">
              Sign In
            </a>
          </div>
          <p style="font-size: 14px; color: #666; line-height: 1.6;">
            Or copy and paste this URL into your browser:<br/>
            <a href="${url}" style="color: #20a895; word-break: break-all;">${url}</a>
          </p>
          <div style="background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 5px; margin: 30px 0;">
            <p style="margin: 0; color: #856404; font-size: 14px;">
              ⚠️ <strong>Security Note:</strong> This link will expire in 24 hours. 
              If you didn't request this email, you can safely ignore it.
            </p>
          </div>
          <p style="font-size: 14px; color: #666; margin-top: 30px;">
            Need help? Contact us at 
            <a href="mailto:${companyEmail}" style="color: #20a895;">${companyEmail}</a>
          </p>
          <p style="font-size: 16px; margin-top: 30px;">
            Best regards,<br/>
            <strong style="color: #1a8c7c;">${companyName} Team</strong>
          </p>
        </div>
        ${getEmailFooter(company)}
      `,
      headers: {
        'Message-ID': `<magic-link-${Date.now()}@${companyDomain}>`,
        'X-Mailer': 'Next.js Email System',
        'List-Unsubscribe': `<mailto:${companyEmail}?subject=Unsubscribe>`,
      },
    })

    return { success: true }
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Error sending magic link email:', error)
    }
    throw error
  }
}

// Send supplier application email
export async function sendSupplierEmail({
  to,
  supplierCompanyName,
  supplierContactName,
  supplierEmail,
  supplierPhone,
  notes,
  fileBuffer,
  fileName,
  company,
}: SupplierEmailOptions) {
  try {
    const transporter = createTransporter()
    
    // Get company data — no hardcoded fallbacks
    const companyName = company?.name || process.env.EMAIL_FROM_NAME || ''
    const companyEmail = company?.email || process.env.EMAIL_FROM || ''
    const companyPhone = company?.phone || ''
    const companyAddress = company?.address || ''
    const companyDomain = company?.domain || new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').hostname

    const textVersion = `
New Supplier Application - ${supplierCompanyName}

A new supplier application has been submitted through the website.

Supplier Information:
Company Name: ${supplierCompanyName}
Contact Name: ${supplierContactName}
Email: ${supplierEmail}
Phone: ${supplierPhone}
Product File: ${fileName}

${notes && notes !== 'No additional notes' ? `Additional Notes:\n${notes}\n\n` : ''}
The product catalog file (${fileName}) is attached to this email. Please review the supplier application and contact them if interested.

Best regards,
The ${companyName} Team
    `.trim()

    await transporter.sendMail({
      from: `${process.env.EMAIL_FROM_NAME || companyName} <${process.env.EMAIL_FROM}>`,
      to,
      replyTo: supplierEmail,
      subject: `New Supplier Application - ${supplierCompanyName}`,
      text: textVersion,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>New Supplier Application</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Arial, sans-serif; background: #f4f4f4;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background: #f4f4f4; padding: 40px 20px;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1);">
                  
                  <!-- Header -->
                  <tr>
                    <td style="background: linear-gradient(135deg, #1a8c7c 0%, #20a895 100%); padding: 40px; text-align: center;">
                      <h1 style="color: white; margin: 0; font-size: 28px; font-weight: bold;">${companyName}</h1>
                      <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0; font-size: 16px;">New Supplier Application</p>
                    </td>
                  </tr>

                  <!-- Content -->
                  <tr>
                    <td style="padding: 40px;">
                      <h2 style="color: #1a8c7c; margin-top: 0; font-size: 24px;">New Supplier Application Received</h2>
                      
                      <p style="font-size: 16px; color: #555; line-height: 1.6; margin: 20px 0;">
                        A new supplier application has been submitted through the website.
                      </p>

                      <!-- Supplier Information -->
                      <div style="background: #f9fafb; border-left: 4px solid #1a8c7c; padding: 20px; border-radius: 8px; margin: 30px 0;">
                        <h3 style="color: #1a8c7c; margin-top: 0; font-size: 18px; margin-bottom: 15px;">Supplier Information</h3>
                        <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 14px; color: #333;">
                          <tr>
                            <td style="padding: 8px 0; font-weight: bold; width: 150px;">Company Name:</td>
                            <td style="padding: 8px 0;">${supplierCompanyName}</td>
                          </tr>
                          <tr>
                            <td style="padding: 8px 0; font-weight: bold;">Contact Name:</td>
                            <td style="padding: 8px 0;">${supplierContactName}</td>
                          </tr>
                          <tr>
                            <td style="padding: 8px 0; font-weight: bold;">Email:</td>
                            <td style="padding: 8px 0;"><a href="mailto:${supplierEmail}" style="color: #20a895; text-decoration: none;">${supplierEmail}</a></td>
                          </tr>
                          <tr>
                            <td style="padding: 8px 0; font-weight: bold;">Phone:</td>
                            <td style="padding: 8px 0;">${supplierPhone}</td>
                          </tr>
                          <tr>
                            <td style="padding: 8px 0; font-weight: bold;">Product File:</td>
                            <td style="padding: 8px 0;">${fileName}</td>
                          </tr>
                        </table>
                      </div>

                      ${notes && notes !== 'No additional notes' ? `
                      <!-- Notes -->
                      <div style="background: #fff3cd; border-left: 4px solid #f59e0b; padding: 20px; border-radius: 8px; margin: 30px 0;">
                        <h3 style="color: #92400e; margin-top: 0; font-size: 18px; margin-bottom: 10px;">Additional Notes</h3>
                        <p style="color: #856404; margin: 0; font-size: 14px; line-height: 1.6;">${notes}</p>
                      </div>
                      ` : ''}

                      <p style="font-size: 14px; color: #666; margin: 30px 0 0 0; line-height: 1.6;">
                        The product catalog file (${fileName}) is attached to this email. Please review the supplier application and contact them if interested.
                      </p>

                      <p style="font-size: 16px; color: #555; margin: 35px 0 0 0; line-height: 1.6;">
                        Best regards,<br/>
                        <strong style="color: #1a8c7c; font-size: 18px;">The ${companyName} Team</strong>
                      </p>
                    </td>
                  </tr>

                  <!-- Footer -->
                  <tr>
                    <td style="background: #f9fafb; padding: 35px 40px; border-top: 1px solid #e5e7eb;">
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center">
                            <p style="margin: 0 0 8px 0; color: #374151; font-size: 14px; font-weight: 600;">${companyName}</p>
                            <p style="margin: 0 0 4px 0; color: #6b7280; font-size: 13px;">${companyAddress}</p>
                            <p style="margin: 0 0 12px 0; color: #6b7280; font-size: 13px;">Phone: ${companyPhone}</p>
                            <p style="margin: 0; color: #6b7280; font-size: 13px;">
                              Email: <a href="mailto:${companyEmail}" style="color: #20a895; text-decoration: none;">${companyEmail}</a>
                            </p>
                            <p style="margin: 15px 0 0 0; color: #9ca3af; font-size: 12px;">
                              © ${new Date().getFullYear()} ${companyName}. All rights reserved.
                            </p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `,
      attachments: [
        {
          filename: fileName,
          content: fileBuffer,
        },
      ],
      headers: {
        'Message-ID': `<supplier-${Date.now()}@${companyDomain}>`,
        'X-Mailer': 'Next.js Email System',
        ...siteFormHeaders(company, 'supplier'),
        'X-Priority': '1',
        'Importance': 'high',
      },
    })

    return { success: true }
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Error sending supplier email:', error)
    }
    throw error
  }
}

interface RfqEmailOptions {
  to: string
  customerName: string
  customerEmail: string
  sku: string
  productName: string
  quantity: number
  message?: string
  productUrl?: string
  company?: CompanyConfig | null
  spam?: SpamScore
}

/** Short product RFQ from the PDP — sent to the tenant company inbox. */
export async function sendProductRfqEmail({
  to,
  customerName,
  customerEmail,
  sku,
  productName,
  quantity,
  message,
  productUrl,
  company,
  spam,
}: RfqEmailOptions) {
  const transporter = createTransporter()
  const companyName = company?.name || process.env.EMAIL_FROM_NAME || ''
  const companyDomain =
    company?.domain ||
    new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').hostname

  const textVersion = `
Product RFQ — ${sku}

Customer: ${customerName}
Email: ${customerEmail}
SKU: ${sku}
Product: ${productName}
Quantity: ${quantity}
${productUrl ? `URL: ${productUrl}\n` : ''}
${message ? `Message:\n${message}\n` : ''}
— ${companyName} website RFQ form
  `.trim()

  await transporter.sendMail({
    from: `${process.env.EMAIL_FROM_NAME || companyName} <${process.env.EMAIL_FROM}>`,
    to,
    replyTo: customerEmail,
    subject: `RFQ ${sku} × ${quantity} — ${customerName}`,
    text: textVersion,
    html: `
      <!DOCTYPE html>
      <html><body style="font-family: Arial, sans-serif; color: #222;">
        <h2 style="margin:0 0 12px;">Product RFQ</h2>
        <p><strong>Customer:</strong> ${escapeHtml(customerName)}<br/>
           <strong>Email:</strong> <a href="mailto:${escapeHtml(customerEmail)}">${escapeHtml(customerEmail)}</a></p>
        <p><strong>SKU:</strong> ${escapeHtml(sku)}<br/>
           <strong>Product:</strong> ${escapeHtml(productName)}<br/>
           <strong>Quantity:</strong> ${quantity}</p>
        ${productUrl ? `<p><a href="${escapeHtml(productUrl)}">Open product page</a></p>` : ''}
        ${message ? `<p><strong>Message:</strong><br/>${escapeHtml(message).replace(/\n/g, '<br/>')}</p>` : ''}
        <hr/>
        <p style="color:#666;font-size:12px;">Sent via ${escapeHtml(companyName)} (${escapeHtml(companyDomain)}) RFQ form</p>
      </body></html>
    `,
    headers: {
      'Message-ID': `<rfq-${sku.replace(/[^A-Za-z0-9._-]/g, '')}-${Date.now()}@${companyDomain}>`,
      'X-Mailer': 'Next.js Email System',
      ...siteFormHeaders(company, 'rfq'),
      ...(spam
        ? {
            'X-Adoris-Spam-Score': String(spam.score),
            'X-Adoris-Spam-Signals': spam.signals.join(', ') || 'none',
          }
        : {}),
    },
  })

  return { success: true }
}

interface ExhibitionVisitorEmailOptions {
  to: string
  name: string
  email: string
  event: string
  stand: string
  page: string
  visitorType?: string
  viewed?: string
}

/** A visitor says they will attend an exhibition and wants an invitation / a meeting at our stand. */
export async function sendExhibitionVisitorEmail({ to, name, email, event, stand, page, visitorType, viewed }: ExhibitionVisitorEmailOptions) {
  const transporter = createTransporter()
  const site = (() => {
    try {
      return new URL(page).hostname
    } catch {
      return 'unknown site'
    }
  })()

  const text = [
    `${event} — visitor request (stand ${stand})`,
    '',
    `Name: ${name}`,
    `Email: ${email}`,
    `Site: ${site}`,
    `Page: ${page}`,
    ...(visitorType ? [`Visitor type: ${visitorType}`] : []),
    ...(viewed ? [`Last project tab viewed: ${viewed}`] : []),
    'Consent to personal data processing: given',
    '',
    'Reply to this email to send the invitation.',
  ].join('\n')

  await transporter.sendMail({
    from: `${process.env.EMAIL_FROM_NAME || 'Adoris Invest Group'} <${process.env.EMAIL_FROM}>`,
    to,
    replyTo: email,
    subject: `${event}: ${name} will visit — send invitation (${site})`,
    text,
    html: `
      <!DOCTYPE html>
      <html><body style="font-family: Arial, sans-serif; color: #222;">
        <h2 style="margin:0 0 12px;">${escapeHtml(event)} — visitor request</h2>
        <p style="margin:0 0 12px;">Stand ${escapeHtml(stand)}</p>
        <p><strong>Name:</strong> ${escapeHtml(name)}<br/>
           <strong>Email:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a><br/>
           <strong>Site:</strong> ${escapeHtml(site)}<br/>
           <strong>Page:</strong> ${escapeHtml(page)}</p>
        <p style="color:#555;">Consent to personal data processing: given.</p>
        <hr/>
        <p style="color:#666;font-size:12px;">Reply to this email to send the invitation.</p>
      </body></html>
    `,
    headers: {
      'Message-ID': `<whx-visitor-${Date.now()}@adorisgroup.com>`,
      'X-Mailer': 'Next.js Email System',
    },
  })

  return { success: true }
}

interface CartQuoteEmailOptions {
  to: string
  customerEmail: string
  country: string
  items: CartQuoteItem[]
  company?: CompanyConfig | null
}

/** Quote request for the whole cart: the cart contents plus the address the quote should be sent to. */
export async function sendCartQuoteRequestEmail({ to, customerEmail, country, items, company }: CartQuoteEmailOptions) {
  const transporter = createTransporter()
  const companyName = company?.name || process.env.EMAIL_FROM_NAME || ''
  const companyDomain =
    company?.domain ||
    new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').hostname
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0)
  const productUrl = (path?: string) => (path ? `https://${companyDomain}${path}` : '')

  const textVersion = [
    `Запрос коммерческого предложения с сайта ${companyDomain}`,
    '',
    `Отправить КП на: ${customerEmail}`,
    `Страна доставки: ${country}`,
    'Согласие на обработку персональных данных: получено',
    '',
    `Позиции в корзине (${items.length}, всего ${totalQty} шт.):`,
    ...items.map(
      (i, n) =>
        `${n + 1}. ${i.manufacturer ? `${i.manufacturer} | ` : ''}${i.sku} | ${i.name} — ${i.quantity} шт.${i.url ? `\n   ${productUrl(i.url)}` : ''}`
    ),
  ].join('\n')

  const cell = 'padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top;'
  const rows = items
    .map(
      (i, n) => `
        <tr>
          <td style="${cell}color:#6b7280;">${n + 1}</td>
          <td style="${cell}">${escapeHtml(i.manufacturer)}</td>
          <td style="${cell}font-family:monospace;white-space:nowrap;">${escapeHtml(i.sku)}</td>
          <td style="${cell}">${i.url ? `<a href="${escapeHtml(productUrl(i.url))}" style="color:#1a8c7c;">${escapeHtml(i.name)}</a>` : escapeHtml(i.name)}</td>
          <td style="${cell}text-align:right;font-weight:bold;white-space:nowrap;">${i.quantity}</td>
        </tr>`
    )
    .join('')

  await transporter.sendMail({
    from: `${process.env.EMAIL_FROM_NAME || companyName} <${process.env.EMAIL_FROM}>`,
    to,
    replyTo: customerEmail,
    subject: `Запрос КП из корзины: ${items.length} поз. — ${customerEmail}`,
    text: textVersion,
    html: `
      <!DOCTYPE html>
      <html><body style="font-family: Arial, sans-serif; color: #222;">
        <h2 style="margin:0 0 12px;">Запрос коммерческого предложения</h2>
        <p style="margin:0 0 16px;font-size:15px;">
          Отправить КП на: <a href="mailto:${escapeHtml(customerEmail)}"><strong>${escapeHtml(customerEmail)}</strong></a><br/>
          Страна доставки: <strong>${escapeHtml(country)}</strong>
        </p>
        <p style="margin:0 0 16px;color:#555;font-size:13px;">Согласие на обработку персональных данных: получено (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)</p>
        <p style="margin:0 0 8px;color:#555;">Позиций: ${items.length}, всего ${totalQty} шт.</p>
        <table cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;width:100%;max-width:800px;">
          <thead>
            <tr style="background:#f3f4f6;text-align:left;">
              <th style="padding:8px 10px;">#</th>
              <th style="padding:8px 10px;">Производитель</th>
              <th style="padding:8px 10px;">Артикул</th>
              <th style="padding:8px 10px;">Наименование</th>
              <th style="padding:8px 10px;text-align:right;">Кол-во</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <hr style="margin-top:24px;"/>
        <p style="color:#666;font-size:12px;">Отправлено из корзины сайта ${escapeHtml(companyDomain)}. Ответ на это письмо уйдёт клиенту.</p>
      </body></html>
    `,
    headers: {
      'Message-ID': `<cart-quote-${Date.now()}@${companyDomain}>`,
      'X-Mailer': 'Next.js Email System',
      ...siteFormHeaders(company, 'rfq'),
    },
  })

  return { success: true }
}
