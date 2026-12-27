import base64
import json
import unittest
from unittest.mock import patch
from subscription import parse, public_address


class SubscriptionTests(unittest.TestCase):
    def test_internal_addresses_rejected(self):
        for addr in ['127.0.0.1','169.254.169.254','10.0.0.1','172.30.11.3','192.168.1.1','224.0.0.1']:
            with self.assertRaises(ValueError):
                public_address(addr,443)

    @patch('subscription.public_address',return_value='192.0.2.1')
    def test_uris_and_base64(self,_):
        body = b'vless://00000000-0000-4000-8000-000000000001@fixture.invalid:443?security=tls&type=ws&path=%2Fa#label'
        self.assertEqual(parse(body),parse(base64.b64encode(body)))
        self.assertEqual(len(parse(body+b'\n'+body)),1)
        self.assertEqual(parse(body)[0]['transport'],{'type':'ws','path':'/a'})

    @patch('subscription.public_address',return_value='192.0.2.1')
    def test_untrusted_routes_and_tls_options_never_copied(self,_):
        node = dict(type='trojan',server='fixture.invalid',server_port=443,password='fixture',
                    tag='untrusted',detour='forbidden',tls=dict(enabled=True,certificate_path='forbidden'))
        data = dict(outbounds=[node,dict(type='direct')],route={},inbounds=[{}],experimental={})
        parsed = parse(json.dumps(data).encode())
        self.assertEqual(len(parsed),1)
        self.assertNotIn('forbidden',json.dumps(parsed))
        self.assertNotIn('untrusted',json.dumps(parsed))
        node['tls']['insecure']=True
        with self.assertRaises(ValueError):
            parse(json.dumps(data).encode())

    def test_empty_or_invalid(self):
        for data in [b'',b'{}',b'invalid',b'{"outbounds":[{"type":"direct"}]}',b'<html>']:
            with self.assertRaises(ValueError):
                parse(data)


if __name__ == '__main__':
    unittest.main()
