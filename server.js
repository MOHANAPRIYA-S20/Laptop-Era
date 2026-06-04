require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

// Nodemailer transporter config
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_PORT === '465', // true for 465, false for other ports
    auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || ''
    }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// API Endpoints

// Get all products
app.get('/api/products', (req, res) => {
    fs.readFile(path.join(__dirname, 'data', 'products.json'), 'utf8', (err, data) => {
        if (err) {
            return res.status(500).json({ error: 'Failed to read products data' });
        }
        res.json(JSON.parse(data));
    });
});

// Get all orders
app.get('/api/orders', (req, res) => {
    fs.readFile(path.join(__dirname, 'data', 'orders.json'), 'utf8', (err, data) => {
        if (err) {
            return res.status(500).json({ error: 'Failed to read orders data' });
        }
        try {
            res.json(JSON.parse(data || '[]'));
        } catch (e) {
            res.json([]);
        }
    });
});

// Cancel/Delete order by ID
app.delete('/api/orders/:orderId', (req, res) => {
    const { orderId } = req.params;
    const { reason } = req.query;
    const ordersPath = path.join(__dirname, 'data', 'orders.json');
    
    fs.readFile(ordersPath, 'utf8', (err, data) => {
        let orders = [];
        if (!err && data) {
            try {
                orders = JSON.parse(data);
            } catch (e) {
                orders = [];
            }
        }
        
        const originalLength = orders.length;
        const cancelledOrder = orders.find(order => order.orderId === orderId);
        orders = orders.filter(order => order.orderId !== orderId);
        
        if (orders.length === originalLength) {
            return res.status(404).json({ error: 'Order not found' });
        }
        
        fs.writeFile(ordersPath, JSON.stringify(orders, null, 2), (writeErr) => {
            if (writeErr) {
                return res.status(500).json({ error: 'Failed to update orders data' });
            }
            
            const cancelReason = reason || 'Not specified (Skipped)';
            
            // Log the cancellation reason in server console
            console.log('\n=======================================');
            console.log(`ORDER CANCELLED: ${orderId}`);
            console.log(`Reason for cancellation: ${cancelReason}`);
            console.log('=======================================\n');
            
            // Append cancellation info to data/cancelled_orders.json
            const cancelledLogPath = path.join(__dirname, 'data', 'cancelled_orders.json');
            fs.readFile(cancelledLogPath, 'utf8', (readLogErr, logData) => {
                let cancelledLogs = [];
                if (!readLogErr && logData) {
                    try {
                        cancelledLogs = JSON.parse(logData);
                    } catch (e) {
                        cancelledLogs = [];
                    }
                }
                
                cancelledLogs.push({
                    orderId,
                    cancelledAt: new Date().toISOString(),
                    reason: cancelReason,
                    originalOrder: cancelledOrder
                });
                
                fs.writeFile(cancelledLogPath, JSON.stringify(cancelledLogs, null, 2), (writeLogErr) => {
                    if (writeLogErr) {
                        console.error('Failed to save cancelled order log:', writeLogErr);
                    }
                });
            });

            res.json({ message: 'Order cancelled successfully', orderId });
        });
    });
});

// Handle Sign-up
app.post('/api/signup', (req, res) => {
    const { username, email, password } = req.body;
    
    if (!username || !email || !password) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    const usersPath = path.join(__dirname, 'data', 'users.json');
    
    fs.readFile(usersPath, 'utf8', (err, data) => {
        let users = [];
        if (!err && data) {
            users = JSON.parse(data);
        }
        
        // Check if user already exists
        const userExists = users.find(u => u.email === email);
        if (userExists) {
            return res.status(400).json({ error: 'User with this email already exists' });
        }
        
        users.push({ username, email, password }); // In a real app, hash the password!
        
        fs.writeFile(usersPath, JSON.stringify(users, null, 2), (err) => {
            if (err) {
                return res.status(500).json({ error: 'Failed to save user data' });
            }
            res.status(201).json({ message: 'User registered successfully' });
        });
    });
});

// Handle Sign-in / Login
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    const usersPath = path.join(__dirname, 'data', 'users.json');
    
    fs.readFile(usersPath, 'utf8', (err, data) => {
        let users = [];
        if (!err && data) {
            try {
                users = JSON.parse(data);
            } catch (e) {
                users = [];
            }
        }
        
        // Find user by email and password
        const user = users.find(u => u.email === email && u.password === password);
        if (!user) {
            return res.status(400).json({ error: 'Invalid email or password' });
        }
        
        res.status(200).json({ 
            message: 'Signed in successfully',
            user: { username: user.username, email: user.email }
        });
    });
});

// Handle Checkout/Purchase
app.post('/api/checkout', (req, res) => {
    const { name, email, phone, address, product } = req.body;

    if (!name || !email || !phone || !address || !product) {
        return res.status(400).json({ error: 'All fields and product details are required' });
    }

    const ordersPath = path.join(__dirname, 'data', 'orders.json');
    const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
    const newOrder = {
        orderId,
        customer: { name, email, phone, address },
        product,
        createdAt: new Date().toISOString()
    };

    fs.readFile(ordersPath, 'utf8', (err, data) => {
        let orders = [];
        if (!err && data) {
            try {
                orders = JSON.parse(data);
            } catch (e) {
                orders = [];
            }
        }

        orders.push(newOrder);

        fs.writeFile(ordersPath, JSON.stringify(orders, null, 2), (err) => {
            if (err) {
                console.error('Failed to save order to JSON file:', err);
                return res.status(500).json({ error: 'Failed to record order details' });
            }

            // Prepare email content
            const receiverEmail = process.env.EMAIL_RECEIVER || 'smohanapriya69@gmail.com';
            const emailHtml = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px; background-color: #f9f9f9;">
                    <div style="text-align: center; border-bottom: 2px solid #0dcaf0; padding-bottom: 10px; margin-bottom: 20px;">
                        <h2 style="color: #0dcaf0; margin: 0;">Laptops Era</h2>
                        <p style="color: #666; font-size: 14px; margin: 5px 0 0 0;">New Order ID: <strong>${orderId}</strong></p>
                    </div>
                    
                    <div style="margin-bottom: 20px;">
                        <h3 style="color: #333; border-bottom: 1px solid #eee; padding-bottom: 5px; margin-bottom: 10px;">Customer Information</h3>
                        <table style="width: 100%; border-collapse: collapse;">
                            <tr>
                                <td style="padding: 5px 0; color: #555; width: 120px;"><strong>Name:</strong></td>
                                <td style="padding: 5px 0; color: #333;">${name}</td>
                            </tr>
                            <tr>
                                <td style="padding: 5px 0; color: #555;"><strong>Email:</strong></td>
                                <td style="padding: 5px 0; color: #333;"><a href="mailto:${email}">${email}</a></td>
                            </tr>
                            <tr>
                                <td style="padding: 5px 0; color: #555;"><strong>Phone:</strong></td>
                                <td style="padding: 5px 0; color: #333;">${phone}</td>
                            </tr>
                            <tr>
                                <td style="padding: 5px 0; color: #555;"><strong>Address:</strong></td>
                                <td style="padding: 5px 0; color: #333;">${address}</td>
                            </tr>
                        </table>
                    </div>

                    <div style="margin-bottom: 20px; background: #fff; padding: 15px; border-radius: 8px; border-left: 4px solid #ffc107; border-top: 1px solid #eee; border-right: 1px solid #eee; border-bottom: 1px solid #eee;">
                        <h3 style="color: #333; margin-top: 0; margin-bottom: 10px;">Ordered Item</h3>
                        <table style="width: 100%; border-collapse: collapse;">
                            <tr>
                                <td style="padding: 5px 0; color: #555; width: 120px;"><strong>Laptop:</strong></td>
                                <td style="padding: 5px 0; color: #333; font-weight: bold;">${product.name}</td>
                            </tr>
                            <tr>
                                <td style="padding: 5px 0; color: #555;"><strong>Specs:</strong></td>
                                <td style="padding: 5px 0; color: #666; font-style: italic;">${product.description}</td>
                            </tr>
                            <tr>
                                <td style="padding: 5px 0; color: #555;"><strong>Price:</strong></td>
                                <td style="padding: 5px 0; color: #28a745; font-weight: bold; font-size: 16px;">₹${product.price}</td>
                            </tr>
                        </table>
                    </div>

                    <div style="text-align: center; color: #888; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 15px;">
                        <p style="margin: 0;">This email was automatically generated by the Laptops Era shop server.</p>
                    </div>
                </div>
            `;

            const mailOptions = {
                from: process.env.SMTP_USER ? `"Laptops Era" <${process.env.SMTP_USER}>` : '"Laptops Era" <orders@laptopsera.com>',
                to: receiverEmail,
                subject: `[Laptops Era] New Purchase Order: ${orderId} (${product.name})`,
                html: emailHtml
            };

            // Check if credentials are set and are not placeholders
            const hasCredentials = process.env.SMTP_USER && 
                                   process.env.SMTP_PASS && 
                                   !process.env.SMTP_USER.includes('YOUR_GMAIL_HERE') && 
                                   !process.env.SMTP_PASS.includes('YOUR_APP_PASSWORD_HERE');

            if (!hasCredentials) {
                console.log('\n=======================================');
                console.log(`NEW ORDER RECEIVED: ${orderId}`);
                console.log(`Recipient: ${receiverEmail}`);
                console.log(`Customer: ${name} (${email}, ${phone})`);
                console.log(`Product: ${product.name} (Price: ${product.price})`);
                console.log('NOTE: SMTP credentials not configured in .env. Skipping live email dispatch.');
                console.log('=======================================\n');
                
                return res.status(200).json({
                    success: true,
                    message: 'Order placed successfully! (Email logged to terminal console due to missing SMTP credentials)',
                    orderId
                });
            }

            transporter.sendMail(mailOptions, (mailErr, info) => {
                if (mailErr) {
                    console.error('Failed to send order email:', mailErr);
                    return res.status(200).json({
                        success: true,
                        message: 'Order saved, but there was an error sending the confirmation email.',
                        orderId,
                        emailError: true
                    });
                }
                console.log(`Email notification sent successfully: ${info.messageId}`);
                res.status(200).json({
                    success: true,
                    message: 'Order placed successfully! Confirmation email has been sent.',
                    orderId
                });
            });
        });
    });
});

// Fallback to index.html for any other requests (SPA behavior if needed, but here just serving static)
app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
